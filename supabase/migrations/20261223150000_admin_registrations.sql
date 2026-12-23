-- People ask for an admin account themselves; a Super Admin confirms it.
-- No Auth account exists until that confirmation. Until then only a bcrypt
-- hash of the chosen password is kept, and the row goes away with the decision.

create table public.admin_registrations (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  display_name text not null check (length(display_name) between 1 and 120),
  requested_role text not null check (requested_role in ('chairperson','secretary','organization_unit','ormawa')),
  requested_unit text not null default '' check (length(requested_unit) <= 120),
  password_hash text not null,
  created_at timestamptz not null default now()
);
alter table public.admin_registrations enable row level security;
revoke all on public.admin_registrations from public, anon, authenticated;

create or replace function public.allow_request(p_kind text, p_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_max integer := case p_kind when 'ddas' then 10 when 'reply' then 20 when 'comment' then 20
    when 'report' then 20 when 'survey' then 40 when 'reset' then 5 when 'register' then 10 end;
  v_window interval := case when p_kind in ('reset','register') then interval '1 hour' else interval '10 minutes' end;
  v_hits integer;
begin
  if v_max is null or length(p_hash) not between 32 and 64 then raise exception 'INVALID_LIMIT'; end if;
  delete from public.request_limits where bucket < now() - interval '1 day';
  insert into public.request_limits as l(key,bucket)
  values(p_kind||':'||p_hash, date_bin(v_window, now(), timestamptz '2026-01-01 00:00+00'))
  on conflict(key,bucket) do update set hits = l.hits + 1
  returning hits into v_hits;
  return v_hits <= v_max;
end $$;

-- Answers the same for a known and an unknown address. The first registration
-- of an address stays, so nobody can swap its password while it waits.
create function public.register_admin(p_email text, p_name text, p_password text, p_role text, p_unit text default '')
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(trim(p_email));
  v_name text := trim(regexp_replace(coalesce(p_name,''),'\s+',' ','g'));
  v_unit text := trim(regexp_replace(coalesce(p_unit,''),'\s+',' ','g'));
  v_hash text; v_id uuid;
begin
  if length(v_name) not between 1 and 120 or length(v_unit) > 120
    or coalesce(length(v_email),0) not between 3 and 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    or coalesce(length(p_password),0) < 12 or octet_length(p_password) > 72
    or coalesce(p_role,'') not in ('chairperson','secretary','organization_unit','ormawa')
    or (p_role in ('organization_unit','ormawa') and v_unit = '') then
    raise exception 'INVALID_REGISTRATION';
  end if;
  delete from public.admin_registrations where created_at < now() - interval '30 days';
  if (select count(*) from public.admin_registrations) >= 100 then raise exception 'REGISTRATION_FULL'; end if;
  v_hash := extensions.crypt(p_password, extensions.gen_salt('bf',10));
  if exists(select 1 from auth.users where lower(email) = v_email) then return true; end if;
  insert into public.admin_registrations(email,display_name,requested_role,requested_unit,password_hash)
  values(v_email,v_name,p_role,v_unit,v_hash)
  on conflict(email) do nothing returning id into v_id;
  if v_id is not null then
    perform private.notify(private.role_holders('super_admin'),'account.registration','Pendaftaran akun baru',
      'Ada pendaftaran akun pengurus yang menunggu konfirmasi Anda.','/admin/iam','account.registration:'||v_id);
  end if;
  return true;
end $$;

create function private.require_super_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.has_active_admin_session()
    or not private.has_active_role('super_admin',null) then raise exception 'SUPER_ADMIN_REQUIRED'; end if;
end $$;

create function public.list_admin_registrations()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_super_admin();
  return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'email',r.email,'name',r.display_name,
      'role',r.requested_role,'unit',r.requested_unit,'createdAt',r.created_at) order by r.created_at)
    from public.admin_registrations r where r.created_at >= now() - interval '30 days'),'[]'::jsonb);
end $$;

-- Reserves the account with the role and unit the Super Admin chose.
create function public.confirm_admin_registration(p_id uuid, p_role text, p_unit uuid default null, p_ormawa_unit uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_reg public.admin_registrations%rowtype; v_result jsonb;
begin
  perform private.require_super_admin();
  select * into v_reg from public.admin_registrations where id = p_id for update;
  if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;
  v_result := private.prepare_admin_account(v_reg.email,v_reg.display_name,p_role,p_unit,p_ormawa_unit);
  if not coalesce((v_result->>'ok')::boolean,false) then return v_result; end if;
  perform public.append_audit_event('user','account.confirm','admin_registration',p_id,
    jsonb_build_object('role',p_role),'success',null,gen_random_uuid());
  return v_result || jsonb_build_object('email',v_reg.email,'name',v_reg.display_name);
end $$;

create function public.reject_admin_registration(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_email text;
begin
  perform private.require_super_admin();
  delete from public.admin_registrations where id = p_id returning email into v_email;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform public.append_audit_event('user','account.reject','admin_registration',p_id,'{}','success',null,gen_random_uuid());
  return jsonb_build_object('ok',true,'email',v_email);
end $$;

-- Only the account service calls the next two.
create function public.admin_registration_hash(p_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select password_hash from public.admin_registrations where id = p_id;
$$;
create function public.finish_admin_registration(p_id uuid, p_invite uuid, p_user uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.finish_admin_email_invite(p_invite,p_user);
  if p_user is not null then delete from public.admin_registrations where id = p_id;
  -- A failed attempt can be repeated right away.
  else update public.admin_email_invites set updated_at = now() - interval '2 minutes' where id = p_invite; end if;
end $$;

revoke all on function private.require_super_admin() from public, anon, authenticated;
revoke all on function public.register_admin(text,text,text,text,text) from public;
grant execute on function public.register_admin(text,text,text,text,text) to anon, authenticated, service_role;
revoke all on function public.list_admin_registrations(), public.confirm_admin_registration(uuid,text,uuid,uuid),
  public.reject_admin_registration(uuid) from public, anon;
grant execute on function public.list_admin_registrations(), public.confirm_admin_registration(uuid,text,uuid,uuid),
  public.reject_admin_registration(uuid) to authenticated;
revoke all on function public.admin_registration_hash(uuid), public.finish_admin_registration(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.admin_registration_hash(uuid), public.finish_admin_registration(uuid,uuid,uuid) to service_role;

notify pgrst, 'reload schema';
