-- Students get their own accounts: they sign up without approval and need one to comment.
-- An account without a role reaches nothing in the admin portal.

-- A registration comes with a password, or from an account that already exists.
alter table public.admin_registrations alter column password_hash drop not null;
alter table public.admin_registrations add column user_id uuid references auth.users(id) on delete cascade;
alter table public.admin_registrations add constraint admin_registrations_one_source check (num_nonnulls(password_hash,user_id) = 1);

-- ---------------------------------------------------------------------------
-- 1. Profiles
-- ---------------------------------------------------------------------------
alter table public.profiles add column avatar_path text
  check (avatar_path is null or avatar_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg|png)$');

-- Owners change their name and picture through save_my_account, never their status.
drop policy if exists profiles_self_update on public.profiles;
revoke insert, update, delete, truncate on public.profiles from anon, authenticated;

-- The part of an email before @ must not become a public name.
create or replace function private.provision_profile_from_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id,display_name,email_normalized,status)
  values(new.id, left(coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'),''),
    nullif(trim(new.raw_user_meta_data->>'full_name'),''), nullif(trim(new.raw_user_meta_data->>'name'),''), 'Pengguna'),120),
    new.email,'active'::public.account_status)
  on conflict(id) do nothing;
  return new;
end $$;

-- Sign-up may not check who owns an address. When Google proves who owns one, a
-- password that someone else may have set for it earlier stops working.
create function private.trust_google_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.provider = 'google' then
    update auth.users set encrypted_password = null where id = new.user_id and encrypted_password is not null;
    delete from auth.sessions where user_id = new.user_id;
  end if;
  return new;
end $$;
revoke all on function private.trust_google_owner() from public, anon, authenticated;
create trigger google_owner_replaces_password after insert on auth.identities
for each row execute function private.trust_google_owner();

create function public.my_account()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name',p.display_name,'email',p.email_normalized,'avatar',p.avatar_path,
    'admin',private.has_active_admin_session(),
    'waiting',exists(select 1 from public.admin_registrations r where r.user_id = p.id))
  from public.profiles p where p.id = auth.uid() and p.status = 'active' and p.deleted_at is null;
$$;

create function public.save_my_account(p_name text, p_avatar text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_name text := trim(regexp_replace(coalesce(p_name,''),'\s+',' ','g')); v_old text;
begin
  select avatar_path into v_old from public.profiles
  where id = auth.uid() and status = 'active' and deleted_at is null for update;
  if not found then raise exception 'UNAUTHORIZED'; end if;
  if length(v_name) not between 2 and 60 then raise exception 'INVALID_NAME'; end if;
  if p_avatar is not null and split_part(p_avatar,'/',1) <> auth.uid()::text then raise exception 'INVALID_AVATAR'; end if;
  update public.profiles set display_name = v_name, avatar_path = p_avatar where id = auth.uid();
  update public.comments set display_name = v_name
  where author_profile_id = auth.uid() and display_mode = 'named' and status = 'published' and display_name is distinct from v_name;
  -- The caller removes the picture that is no longer used.
  return case when v_old is distinct from p_avatar then v_old end;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Profile pictures
-- ---------------------------------------------------------------------------
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('avatars','avatars',true,524288,array['image/webp','image/jpeg','image/png'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create function private.avatar_allowed(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg|png)$' and split_part(p_name,'/',1) = auth.uid()::text
    and exists(select 1 from public.profiles where id = auth.uid() and status = 'active' and deleted_at is null)
    and (select count(*) from storage.objects where bucket_id = 'avatars' and name like auth.uid()::text||'/%') < 5;
$$;
revoke all on function private.avatar_allowed(text) from public, anon;
grant execute on function private.avatar_allowed(text) to authenticated;
create policy avatars_owner_insert on storage.objects for insert to authenticated
with check (bucket_id = 'avatars' and private.avatar_allowed(name));
create policy avatars_owner_read on storage.objects for select to authenticated
using (bucket_id = 'avatars' and split_part(name,'/',1) = (select auth.uid())::text);
create policy avatars_owner_delete on storage.objects for delete to authenticated
using (bucket_id = 'avatars' and split_part(name,'/',1) = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- 3. Comments belong to an account
-- ---------------------------------------------------------------------------
-- Who wrote an anonymous comment stays in the database: visitors, members and
-- the admin portal cannot read this column, and no audit entry names the author.
revoke all on public.comments from anon, authenticated;
grant select (id,thread_id,parent_id,depth,display_mode,display_name,body,status,published_at,delete_tombstone)
  on public.comments to anon, authenticated;
create index if not exists comments_author_idx on public.comments(author_profile_id);

drop function public.create_public_comment(text,uuid,text,text,text,text,uuid);
drop function public.delete_own_comment(uuid,text,uuid);

create function public.create_comment(p_thread_key text, p_body text, p_anonymous boolean, p_parent_id uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_name text; v_thread public.comment_threads%rowtype; v_depth integer := 0; v_id uuid;
begin
  select display_name into v_name from public.profiles where id = auth.uid() and status = 'active' and deleted_at is null;
  if not found then raise exception 'LOGIN_REQUIRED'; end if;
  select * into v_thread from public.comment_threads where resource_key = p_thread_key and status = 'active';
  if not found then raise exception 'COMMENT_THREAD_UNAVAILABLE'; end if;
  if coalesce(length(trim(p_body)),0) not between 2 and 4000 or p_anonymous is null then raise exception 'COMMENT_INVALID'; end if;
  if p_parent_id is not null then
    select depth + 1 into v_depth from public.comments
    where id = p_parent_id and thread_id = v_thread.id and status = 'published' and deleted_at is null;
    if not found or v_depth > v_thread.max_depth then raise exception 'COMMENT_PARENT_INVALID'; end if;
  end if;
  insert into public.comments(thread_id,parent_id,depth,display_mode,display_name,body,status,published_at,author_profile_id)
  values(v_thread.id,p_parent_id,v_depth,case when p_anonymous then 'anonymous' else 'named' end,
    case when not p_anonymous then left(v_name,60) end,trim(p_body),'published',now(),auth.uid())
  returning id into v_id;
  return v_id;
end $$;

create function public.list_comments(p_thread_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'parent_id',c.parent_id,'depth',c.depth,'body',c.body,
      'published_at',c.published_at,'delete_tombstone',c.delete_tombstone,
      'display_name',case when c.display_mode = 'named' and c.status = 'published' then c.display_name end,
      'avatar',case when c.display_mode = 'named' and c.status = 'published' then p.avatar_path end,
      'mine',c.status = 'published' and c.author_profile_id is not null and c.author_profile_id = auth.uid())
    order by c.published_at),'[]'::jsonb)
  from public.comments c join public.comment_threads t on t.id = c.thread_id and t.status = 'active'
  left join public.profiles p on p.id = c.author_profile_id and p.status = 'active' and p.deleted_at is null
  where t.resource_key = p_thread_key and (c.status = 'published' or (c.status = 'deleted' and c.delete_tombstone));
$$;

create function public.delete_own_comment(p_comment_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_replies boolean;
begin
  perform 1 from public.comments where id = p_comment_id and author_profile_id = auth.uid() and status = 'published' for update;
  if not found then return false; end if;
  select exists(select 1 from public.comments where parent_id = p_comment_id
    and (status = 'published' or delete_tombstone)) into v_replies;
  update public.comments set status = 'deleted', deleted_at = now(), updated_at = now(), delete_tombstone = v_replies,
    display_mode = 'anonymous', display_name = null,
    body = case when v_replies then '[Komentar dihapus penulisnya]' else '' end where id = p_comment_id;
  update public.comment_reports set status = 'resolved', updated_at = now() where comment_id = p_comment_id and status = 'open';
  return true;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Limits
-- ---------------------------------------------------------------------------
create or replace function public.allow_request(p_kind text, p_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_max integer := case p_kind when 'ddas' then 10 when 'reply' then 20 when 'comment' then 20
    when 'report' then 20 when 'survey' then 40 when 'reset' then 5 when 'register' then 10
    when 'signup' then 60 when 'signup_all' then 300 when 'login' then 20 when 'account' then 20 end;
  v_window interval := case when p_kind in ('reset','register','signup','signup_all') then interval '1 hour' else interval '10 minutes' end;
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

-- ---------------------------------------------------------------------------
-- 5. A member can ask for an admin role with the account they already have
-- ---------------------------------------------------------------------------
-- Both answer with a short code. The person tells it to the Super Admin, which
-- shows that the waiting registration is really theirs.
create function private.registration_code(p_id uuid)
returns text language sql immutable set search_path = '' as $$ select upper(left(p_id::text,6)) $$;

create function private.announce_registration(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  select private.notify(private.role_holders('super_admin'),'account.registration','Pendaftaran akun baru',
    'Ada pendaftaran akun pengurus yang menunggu konfirmasi Anda.','/admin/iam','account.registration:'||p_id);
$$;

drop function public.register_admin(text,text,text,text,text);
create function public.register_admin(p_email text, p_name text, p_password text, p_role text, p_unit text default '')
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(trim(p_email));
  v_name text := trim(regexp_replace(coalesce(p_name,''),'\s+',' ','g'));
  v_unit text := trim(regexp_replace(coalesce(p_unit,''),'\s+',' ','g'));
  v_hash text; v_id uuid;
begin
  if length(v_name) not between 1 and 120 or length(v_unit) > 120
    or coalesce(length(v_email),0) not between 3 and 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    or coalesce(length(p_password),0) < 8 or octet_length(p_password) > 72
    or coalesce(p_role,'') not in ('chairperson','secretary','organization_unit','ormawa')
    or (p_role in ('organization_unit','ormawa') and v_unit = '') then
    raise exception 'INVALID_REGISTRATION';
  end if;
  delete from public.admin_registrations where created_at < now() - interval '30 days';
  if (select count(*) from public.admin_registrations) >= 100 then raise exception 'REGISTRATION_FULL'; end if;
  v_hash := extensions.crypt(p_password, extensions.gen_salt('bf',10));
  if not exists(select 1 from auth.users where lower(email) = v_email) then
    insert into public.admin_registrations(email,display_name,requested_role,requested_unit,password_hash)
    values(v_email,v_name,p_role,v_unit,v_hash)
    on conflict(email) do nothing returning id into v_id;
    if v_id is not null then perform private.announce_registration(v_id); end if;
  end if;
  -- An address that is already known gets a code that matches nothing.
  return private.registration_code(coalesce(v_id,gen_random_uuid()));
end $$;

create function public.request_admin_role(p_role text, p_unit text default '')
returns text language plpgsql security definer set search_path = '' as $$
declare v_profile public.profiles%rowtype; v_unit text := trim(regexp_replace(coalesce(p_unit,''),'\s+',' ','g')); v_id uuid;
begin
  select * into v_profile from public.profiles where id = auth.uid() and status = 'active' and deleted_at is null;
  if not found then raise exception 'LOGIN_REQUIRED'; end if;
  if private.has_active_admin_session() then raise exception 'ALREADY_ADMIN'; end if;
  if coalesce(p_role,'') not in ('chairperson','secretary','organization_unit','ormawa') or length(v_unit) > 120
    or (p_role in ('organization_unit','ormawa') and v_unit = '') then raise exception 'INVALID_REGISTRATION'; end if;
  delete from public.admin_registrations where created_at < now() - interval '30 days' or user_id = auth.uid();
  if (select count(*) from public.admin_registrations) >= 100 then raise exception 'REGISTRATION_FULL'; end if;
  insert into public.admin_registrations(email,display_name,requested_role,requested_unit,user_id)
  values(lower(v_profile.email_normalized::text),v_profile.display_name,p_role,v_unit,auth.uid())
  on conflict(email) do nothing returning id into v_id;
  if v_id is null then raise exception 'REGISTRATION_WAITING'; end if;
  perform private.announce_registration(v_id);
  return private.registration_code(v_id);
end $$;

create or replace function public.list_admin_registrations()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_super_admin();
  return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'email',r.email,'name',r.display_name,
      'role',r.requested_role,'unit',r.requested_unit,'code',private.registration_code(r.id),'member',r.user_id is not null,
      'createdAt',r.created_at) order by r.created_at)
    from public.admin_registrations r where r.created_at >= now() - interval '30 days'),'[]'::jsonb);
end $$;

create or replace function public.confirm_admin_registration(p_id uuid, p_role text, p_unit uuid default null, p_ormawa_unit uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_reg public.admin_registrations%rowtype; v_result jsonb; v_role uuid;
begin
  perform private.require_super_admin();
  select * into v_reg from public.admin_registrations where id = p_id for update;
  if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;
  if v_reg.user_id is null then
    v_result := private.prepare_admin_account(v_reg.email,v_reg.display_name,p_role,p_unit,p_ormawa_unit);
    if not coalesce((v_result->>'ok')::boolean,false) then return v_result; end if;
  else
    -- The account exists, so the role is all it still needs.
    select id into v_role from public.roles where key = p_role and status = 'active';
    if v_role is null then return jsonb_build_object('ok',false,'code','invalid_role'); end if;
    if p_role = 'ormawa' then
      if p_unit is not null or not exists(select 1 from public.ormawa_units where id = p_ormawa_unit and status = 'active' and deleted_at is null) then
        return jsonb_build_object('ok',false,'code','invalid_ormawa_unit'); end if;
    elsif p_ormawa_unit is not null then return jsonb_build_object('ok',false,'code','ormawa_role_required');
    elsif (p_role = 'organization_unit' and p_unit is null) or (p_unit is not null
      and not exists(select 1 from public.dpm_units where id = p_unit and status = 'active' and deleted_at is null)) then
      return jsonb_build_object('ok',false,'code','invalid_unit'); end if;
    if not exists(select 1 from public.profiles where id = v_reg.user_id and status = 'active' and deleted_at is null) then
      return jsonb_build_object('ok',false,'code','not_found'); end if;
    insert into public.user_roles(profile_id,role_id,unit_id,ormawa_unit_id,period_id,granted_by,reason)
    values(v_reg.user_id,v_role,p_unit,p_ormawa_unit,(select period_id from public.dpm_units where id = p_unit),auth.uid(),'Pendaftaran pengurus dikonfirmasi');
    delete from public.admin_registrations where id = p_id;
    v_result := jsonb_build_object('ok',true,'id',p_id,'done',true);
  end if;
  perform public.append_audit_event('user','account.confirm','admin_registration',p_id,
    jsonb_build_object('role',p_role),'success',null,gen_random_uuid());
  return v_result || jsonb_build_object('email',v_reg.email,'name',v_reg.display_name);
end $$;

-- The admin user list keeps to people with a role; members are not listed there.
do $$
declare v_old text := pg_get_functiondef('public.get_admin_portal_snapshot()'::regprocedure); v_new text;
begin
  v_new := replace(v_old,'from public.profiles p where p.deleted_at is null) x)',
    'from public.profiles p where p.deleted_at is null and exists(select 1 from public.user_roles m where m.profile_id = p.id and m.deleted_at is null)) x)');
  if v_new = v_old then raise exception 'SNAPSHOT_USERS_NOT_FOUND'; end if;
  execute v_new;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Who may call what
-- ---------------------------------------------------------------------------
revoke all on function private.registration_code(uuid), private.announce_registration(uuid) from public, anon, authenticated;
revoke all on function public.my_account(), public.save_my_account(text,text), public.create_comment(text,text,boolean,uuid),
  public.delete_own_comment(uuid), public.request_admin_role(text,text) from public, anon;
grant execute on function public.my_account(), public.save_my_account(text,text), public.create_comment(text,text,boolean,uuid),
  public.delete_own_comment(uuid), public.request_admin_role(text,text) to authenticated;
revoke all on function public.list_comments(text), public.register_admin(text,text,text,text,text) from public;
grant execute on function public.list_comments(text), public.register_admin(text,text,text,text,text) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
