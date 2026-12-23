-- Unit and ORMAWA accounts become usable, and every role sees only its own work.
-- Notifications are created by the events themselves and queued for delivery to
-- devices and email. Existing records, accounts, and custom permissions are kept.

-- Role keys are identifiers that every permission check compares. Some databases
-- had them renamed by hand ('Super Admin'), which switched those checks off.
-- The display names stay as they are.
update public.roles r
set key = lower(replace(r.key, ' ', '_'))
where r.key <> lower(replace(r.key, ' ', '_'))
  and lower(replace(r.key, ' ', '_')) in
    ('super_admin','chairperson','secretary','organization_unit','ormawa')
  and not exists (
    select 1 from public.roles o where o.key = lower(replace(r.key, ' ', '_'))
  );

-- ---------------------------------------------------------------------------
-- 1. Scoped permission checks
-- ---------------------------------------------------------------------------
-- public.has_permission treats a role without a DPM unit as global, which would
-- also make an ORMAWA role global. This check knows both kinds of unit: calling
-- it without a unit asks for organization-wide access.
create function private.profile_allows(p_profile uuid, p_key text, p_unit uuid default null, p_ormawa uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  with me as (
    select p.id from public.profiles p
    where p.id = p_profile and p.status = 'active' and p.deleted_at is null
  ), decisions as (
    select rp.effect
    from me
    join public.user_roles ur on ur.profile_id = me.id and ur.deleted_at is null
      and ur.starts_at <= now() and (ur.ends_at is null or ur.ends_at > now())
    join public.roles r on r.id = ur.role_id and r.status = 'active'
    join public.role_permissions rp on rp.role_id = r.id
    join public.permissions p on p.id = rp.permission_id and p.key = p_key
    where r.key not in ('organization_unit','ormawa')
      or (r.key = 'organization_unit' and ur.unit_id = p_unit)
      or (r.key = 'ormawa' and ur.ormawa_unit_id = p_ormawa)
    union all
    select sg.effect
    from me
    join public.scoped_grants sg on sg.profile_id = me.id and sg.deleted_at is null
      and sg.starts_at <= now() and (sg.ends_at is null or sg.ends_at > now())
      and sg.resource_id is null and (sg.unit_id is null or sg.unit_id = p_unit)
    join public.permissions p on p.id = sg.permission_id and p.key = p_key
  )
  select exists(select 1 from decisions where effect = 'allow')
    and not exists(select 1 from decisions where effect = 'deny');
$$;

create function private.allows(p_key text, p_unit uuid default null, p_ormawa uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.profile_allows((select auth.uid()), p_key, p_unit, p_ormawa);
$$;

create function private.holders(p_key text, p_unit uuid default null, p_ormawa uuid default null)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(p.id), '{}') from public.profiles p
  where p.status = 'active' and p.deleted_at is null
    and private.profile_allows(p.id, p_key, p_unit, p_ormawa);
$$;

create function private.role_holders(p_role text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct p.id), '{}')
  from public.profiles p
  join public.user_roles ur on ur.profile_id = p.id and ur.deleted_at is null
    and ur.starts_at <= now() and (ur.ends_at is null or ur.ends_at > now())
  join public.roles r on r.id = ur.role_id and r.key = p_role and r.status = 'active'
  where p.status = 'active' and p.deleted_at is null;
$$;

create function private.my_units()
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct ur.unit_id), '{}')
  from public.user_roles ur join public.roles r on r.id = ur.role_id and r.status = 'active'
  where ur.profile_id = (select auth.uid()) and r.key = 'organization_unit' and ur.unit_id is not null
    and ur.deleted_at is null and ur.starts_at <= now() and (ur.ends_at is null or ur.ends_at > now());
$$;

create function private.my_ormawa_units()
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct ur.ormawa_unit_id), '{}')
  from public.user_roles ur join public.roles r on r.id = ur.role_id and r.status = 'active'
  where ur.profile_id = (select auth.uid()) and r.key = 'ormawa' and ur.ormawa_unit_id is not null
    and ur.deleted_at is null and ur.starts_at <= now() and (ur.ends_at is null or ur.ends_at > now());
$$;

create function private.is_dpm_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id and r.status = 'active'
    where ur.profile_id = (select auth.uid()) and r.key <> 'ormawa'
      and ur.deleted_at is null and ur.starts_at <= now() and (ur.ends_at is null or ur.ends_at > now()));
$$;

insert into public.permissions(key,resource,action,scope_kind,description,risk_level) values
('ddas.read.assigned','ddas','read','assigned','Read assigned cases','high'),
('ddas.update.assigned','ddas','update','assigned','Transition assigned cases','high'),
('ormawa.update.own','ormawa','update','own','Edit the assigned ORMAWA profile page','normal')
on conflict(key) do nothing;

insert into public.role_permissions(role_id,permission_id,effect)
select r.id,p.id,'allow'::public.permission_effect
from public.roles r join public.permissions p on p.key in ('ddas.read.assigned','ddas.update.assigned')
where r.key in ('organization_unit','ormawa')
on conflict(role_id,permission_id) do nothing;

-- An ORMAWA account has no reason to read every DPM draft.
delete from public.role_permissions rp using public.roles r, public.permissions p
where rp.role_id = r.id and rp.permission_id = p.id and r.key = 'ormawa' and p.key = 'content.read.all';

-- ---------------------------------------------------------------------------
-- 2. ORMAWA as page owner and as case handler
-- ---------------------------------------------------------------------------
alter table public.organizations add column ormawa_unit_id uuid references public.ormawa_units(id) on delete set null;
do $$ declare v_unit record; begin
  for v_unit in select id,name,code from public.ormawa_units where deleted_at is null order by created_at loop
    update public.organizations set ormawa_unit_id = v_unit.id where id = (
      select o.id from public.organizations o
      where o.deleted_at is null and o.type = 'ormawa' and o.ormawa_unit_id is null
        and (lower(trim(o.name)) = lower(trim(v_unit.name))
          or upper(trim(o.short_name)) = v_unit.code
          or upper(replace(o.slug,'-','_')) = replace(v_unit.code,'-','_'))
      order by (lower(trim(o.name)) = lower(trim(v_unit.name))) desc, o.sort_order limit 1);
  end loop;
end $$;
create unique index organizations_ormawa_unit_uq on public.organizations(ormawa_unit_id)
where ormawa_unit_id is not null and deleted_at is null;

alter table public.ddas_cases add column assigned_ormawa_unit_id uuid references public.ormawa_units(id) on delete set null;
create index ddas_cases_unit_idx on public.ddas_cases(assigned_unit_id);
create index ddas_cases_ormawa_idx on public.ddas_cases(assigned_ormawa_unit_id);
alter table public.ddas_assignments alter column unit_id drop not null;
alter table public.ddas_assignments add column ormawa_unit_id uuid references public.ormawa_units(id) on delete restrict;
alter table public.ddas_assignments add constraint ddas_assignments_one_handler
  check (num_nonnulls(unit_id, ormawa_unit_id) = 1);
-- Notes written by an ORMAWA stay readable for that ORMAWA; DPM notes do not reach it.
alter table public.ddas_internal_notes add column ormawa_unit_id uuid references public.ormawa_units(id) on delete restrict;

create or replace function private.can_read_ddas(p_case uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_active_admin_session() and exists(
    select 1 from public.ddas_cases c where c.id = p_case
      and private.allows('ddas.read.assigned', c.assigned_unit_id, c.assigned_ormawa_unit_id));
$$;

create or replace function public.valid_ddas_transition(from_state public.ddas_status, to_state public.ddas_status)
returns boolean language sql immutable set search_path = public as $$
  select case
    when from_state='received' then to_state in ('triaged','rejected_out_of_scope')
    when from_state='triaged' then to_state in ('assigned','in_progress','rejected_out_of_scope')
    when from_state='assigned' then to_state in ('in_progress','waiting_for_information','rejected_out_of_scope')
    when from_state='in_progress' then to_state in ('waiting_for_information','resolved')
    when from_state='waiting_for_information' then to_state in ('in_progress','resolved')
    when from_state='resolved' then to_state in ('closed','reopened')
    when from_state='closed' then to_state='reopened'
    when from_state='rejected_out_of_scope' then to_state='reopened'
    when from_state='reopened' then to_state in ('assigned','in_progress')
    else false end
$$;

-- ---------------------------------------------------------------------------
-- 3. Device subscriptions and the delivery queue (public.jobs)
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null, p256dh text not null, auth_key text not null,
  profile_id uuid references public.profiles(id) on delete cascade,
  case_id uuid references public.ddas_cases(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(profile_id, case_id) = 1)
);
create unique index push_subscriptions_owner_uq on public.push_subscriptions(endpoint, coalesce(profile_id, case_id));
create index push_subscriptions_profile_idx on public.push_subscriptions(profile_id) where profile_id is not null;
create index push_subscriptions_case_idx on public.push_subscriptions(case_id) where case_id is not null;
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from public, anon, authenticated;

-- Only addresses of real browser push services are stored, because the server
-- later sends requests to them.
create function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_ticket text default null, p_secret_hash text default null
) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_case uuid; v_user uuid := auth.uid();
begin
  if length(p_endpoint) > 1000 or p_p256dh !~ '^[A-Za-z0-9_-]{87}=?$' or p_auth !~ '^[A-Za-z0-9_-]{22}(==)?$'
    or p_endpoint !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/' then
    raise exception 'INVALID_SUBSCRIPTION';
  end if;
  if p_ticket is not null then
    select id into v_case from public.ddas_cases
    where ticket_public_id = p_ticket and tracking_secret_hash = p_secret_hash and anonymized_at is null for update;
    if v_case is null then raise exception 'INVALID_RECEIPT'; end if;
    if (select count(*) from public.push_subscriptions where case_id = v_case and endpoint <> p_endpoint) >= 5 then
      raise exception 'SUBSCRIPTION_LIMIT';
    end if;
    v_user := null;
  elsif not private.has_active_admin_session() then
    raise exception 'UNAUTHORIZED';
  else
    -- One browser serves one signed-in admin at a time.
    delete from public.push_subscriptions where endpoint = p_endpoint and profile_id is not null and profile_id <> v_user;
  end if;
  insert into public.push_subscriptions(endpoint,p256dh,auth_key,profile_id,case_id)
  values(p_endpoint,p_p256dh,p_auth,v_user,v_case)
  on conflict(endpoint,(coalesce(profile_id,case_id))) do update set p256dh=excluded.p256dh, auth_key=excluded.auth_key;
  return true;
end $$;

-- Knowing the unguessable endpoint proves that the caller is that browser.
create function public.remove_push_subscription(p_endpoint text, p_admin boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_subscriptions
  where endpoint = p_endpoint and (profile_id is not null) = coalesce(p_admin, false);
  return found;
end $$;

create function private.notify(p_to uuid[], p_type text, p_title text, p_message text, p_path text, p_key text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications(recipient_id,type,title,message_safe,target_path,dedupe_key)
  select distinct x, p_type, p_title, p_message, p_path, p_key
  from unnest(p_to) x where x is distinct from (select auth.uid())
  on conflict(recipient_id,dedupe_key) do nothing;
$$;

create function private.queue_admin_push() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.jobs(type,payload,dedupe_key)
  select 'push', jsonb_build_object('subscriptionId',s.id,'title',new.title,'body',new.message_safe,
    'path',coalesce(new.target_path,'/admin/notifications')), 'push:'||new.id||':'||s.id
  from public.push_subscriptions s where s.profile_id = new.recipient_id
  on conflict do nothing;
  return new;
end $$;
create trigger notifications_queue_push after insert on public.notifications
for each row execute function private.queue_admin_push();

create function private.queue_reporter_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.published_at is null then return new; end if;
  insert into public.jobs(type,payload,dedupe_key)
  select 'push', jsonb_build_object('subscriptionId',s.id,'title','Kabar aspirasi Anda',
    'body','Ada perkembangan baru. Buka untuk melihatnya.','path','/ddas#lacak-aspirasi'), 'push:'||new.id||':'||s.id
  from public.push_subscriptions s where s.case_id = new.case_id
  on conflict do nothing;
  insert into public.jobs(type,payload,dedupe_key)
  select 'email', jsonb_build_object('contactId',k.id,'ticket',c.ticket_public_id,'state',new.state), 'email:'||new.id||':'||k.id
  from public.ddas_private_contacts k join public.ddas_cases c on c.id = k.case_id
  where k.case_id = new.case_id and k.notification_opt_in
  on conflict do nothing;
  return new;
end $$;
create trigger ddas_timeline_queue_update after insert on public.ddas_public_timeline
for each row execute function private.queue_reporter_update();

-- The contact is stored after the first timeline entry, so receipt mail starts here.
create function private.queue_reporter_receipt() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.notification_opt_in then
    insert into public.jobs(type,payload,dedupe_key)
    select 'email', jsonb_build_object('contactId',new.id,'ticket',c.ticket_public_id,'state','received'), 'email:receipt:'||new.id
    from public.ddas_cases c where c.id = new.case_id
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger ddas_contact_queue_receipt after insert on public.ddas_private_contacts
for each row execute function private.queue_reporter_receipt();

create function public.claim_deliveries(p_types text[], p_limit integer default 20)
returns table(id uuid, type text, payload jsonb, endpoint text, p256dh text, auth_key text, contact_ciphertext text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  -- Old news is dropped instead of arriving days late.
  update public.jobs j set status='expired', updated_at=now()
  where j.type in ('push','email') and j.status in ('pending','retry','running') and j.created_at < now() - interval '48 hours';
  update public.jobs j set status='retry', updated_at=now()
  where j.type in ('push','email') and j.status='running' and j.locked_at < now() - interval '10 minutes';
  delete from public.jobs j where j.type in ('push','email')
    and j.status in ('done','expired','failed') and j.created_at < now() - interval '30 days';
  return query
  with picked as (
    select j.id from public.jobs j
    where j.type = any(p_types) and j.type in ('push','email') and j.status in ('pending','retry') and j.run_after <= now()
    order by j.created_at limit least(greatest(p_limit,1),100) for update skip locked
  ), claimed as (
    update public.jobs j set status='running', attempts=j.attempts+1, locked_at=now(), updated_at=now()
    from picked where j.id = picked.id returning j.id, j.type, j.payload
  )
  select c.id, c.type, c.payload, s.endpoint, s.p256dh, s.auth_key, k.address_ciphertext
  from claimed c
  left join public.push_subscriptions s on c.type='push' and s.id = (c.payload->>'subscriptionId')::uuid
  left join public.ddas_private_contacts k on c.type='email' and k.id = (c.payload->>'contactId')::uuid and k.notification_opt_in;
end $$;

create function public.finish_delivery(p_id uuid, p_result text, p_error text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_job public.jobs%rowtype;
begin
  select * into v_job from public.jobs where id = p_id and status = 'running' for update;
  if not found then return; end if;
  if p_result = 'gone' then
    delete from public.push_subscriptions where id = (v_job.payload->>'subscriptionId')::uuid;
  end if;
  update public.jobs set updated_at=now(), last_error_code=left(p_error,120),
    status=case when p_result in ('done','gone') then 'done' when attempts >= max_attempts then 'failed' else 'retry' end,
    run_after=now() + make_interval(mins => attempts * attempts)
  where id = p_id;
end $$;

create function public.stop_reporter_email(p_contact uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.ddas_private_contacts set notification_opt_in = false where id = p_contact;
  return found;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Events that notify people
-- ---------------------------------------------------------------------------
create function private.notify_new_case() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(private.holders('ddas.read.assigned'),'ddas.new','Aspirasi baru',
    'Ada aspirasi baru yang menunggu ditinjau.','/admin/ddas?tiket='||new.ticket_public_id,'ddas.new:'||new.id);
  return new;
end $$;
create trigger ddas_cases_notify after insert on public.ddas_cases
for each row execute function private.notify_new_case();

create function private.notify_assignment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_ticket text; v_to uuid[];
begin
  select ticket_public_id into v_ticket from public.ddas_cases where id = new.case_id;
  select coalesce(array_agg(x),'{}') into v_to
  from unnest(private.holders('ddas.read.assigned',new.unit_id,new.ormawa_unit_id)) x
  where x <> all(private.holders('ddas.read.assigned'));
  perform private.notify(v_to,'ddas.assigned','Aspirasi diteruskan ke Anda',
    'Ada aspirasi yang perlu ditangani unit Anda.','/admin/ddas?tiket='||v_ticket,'ddas.assigned:'||new.id);
  return new;
end $$;
create trigger ddas_assignments_notify after insert on public.ddas_assignments
for each row execute function private.notify_assignment();

create function private.notify_case_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_case public.ddas_cases%rowtype;
begin
  if new.from_status is null or new.to_status = 'assigned' then return new; end if;
  select * into v_case from public.ddas_cases where id = new.case_id;
  perform private.notify(private.holders('ddas.read.assigned',v_case.assigned_unit_id,v_case.assigned_ormawa_unit_id),
    'ddas.status','Status aspirasi berubah','Buka D-DAS untuk melihat perkembangannya.',
    '/admin/ddas?tiket='||v_case.ticket_public_id,'ddas.status:'||new.id);
  return new;
end $$;
create trigger ddas_case_events_notify after insert on public.ddas_case_events
for each row execute function private.notify_case_event();

create function private.notify_note() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_case public.ddas_cases%rowtype;
begin
  select * into v_case from public.ddas_cases where id = new.case_id;
  perform private.notify(private.holders('ddas.read.assigned',v_case.assigned_unit_id,new.ormawa_unit_id),
    'ddas.note','Catatan baru di aspirasi','Pengurus lain menulis catatan pada aspirasi yang Anda tangani.',
    '/admin/ddas?tiket='||v_case.ticket_public_id,'ddas.note:'||new.id);
  return new;
end $$;
create trigger ddas_notes_notify after insert on public.ddas_internal_notes
for each row execute function private.notify_note();

create function private.notify_comment_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(private.holders('comments.moderate.all'),'comment.reported','Komentar dilaporkan',
    'Ada komentar publik yang perlu diperiksa.','/admin/comments','comment.reported:'||new.comment_id);
  return new;
end $$;
create trigger comment_reports_notify after insert on public.comment_reports
for each row execute function private.notify_comment_report();

create function private.notify_approval() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or new.stage is distinct from old.stage) then
    perform private.notify(private.role_holders(new.stage),'approval.pending','Tulisan menunggu persetujuan',
      'Ada tulisan unit yang perlu Anda putuskan.','/admin/approvals','approval.pending:'||new.stage||':'||new.id);
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('approved','changes_requested','rejected') then
    perform private.notify(array[new.requested_by],'approval.decided',
      case when new.status='approved' then 'Tulisan Anda terbit' else 'Tulisan Anda perlu diperbaiki' end,
      case when new.status='approved' then 'Tulisan sudah disetujui dan tampil di situs.' else 'Baca catatannya, perbaiki, lalu ajukan lagi.' end,
      '/admin/approvals','approval.decided:'||new.id);
  end if;
  return new;
end $$;
create trigger approval_requests_notify after insert or update on public.approval_requests
for each row execute function private.notify_approval();

-- An approved text used to stop at "approved" and never reached the site.
create or replace function private.apply_content_approval_result(
  p_resource_id uuid, p_result text, p_actor_id uuid, p_reason text, p_source text, p_approval_request_id uuid
) returns void language plpgsql security definer set search_path = '' as $$
declare wf public.workflow_instances%rowtype; next_state public.content_status;
begin
  if p_result = 'approved' then next_state := 'published';
  elsif p_result in ('changes_requested','rejected') then next_state := 'changes_requested';
  else return; end if;
  select * into wf from public.workflow_instances where content_id = p_resource_id for update;
  if not found then return; end if;
  update public.contents set status = next_state, review_due_at = null, updated_at = now(),
    published_at = case when next_state = 'published' then coalesce(published_at, now()) else published_at end
  where id = p_resource_id and deleted_at is null;
  update public.workflow_instances set state = next_state,
    approved_by = case when next_state = 'published' then p_actor_id end,
    approved_at = case when next_state = 'published' then now() end,
    version = version + 1, updated_at = now()
  where id = wf.id;
  insert into public.workflow_events(workflow_id,from_state,to_state,actor_id,reason,metadata)
  values(wf.id, wf.state, next_state, p_actor_id,
    coalesce(nullif(trim(p_reason),''), case when p_source='system_fallback' then 'System fallback approval after SLA expiry' else 'Approval decision' end),
    jsonb_build_object('approvalRequestId',p_approval_request_id,'decisionSource',p_source,'policy','organization_unit_36h_12h'));
end $$;

-- ---------------------------------------------------------------------------
-- 5. Case evidence: notes, staff files, and contact come back to the handlers
-- ---------------------------------------------------------------------------
create or replace function public.admin_ddas_evidence(p_case uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_case public.ddas_cases%rowtype; v_dpm boolean;
begin
  if not private.can_read_ddas(p_case) then raise exception 'FORBIDDEN'; end if;
  select * into v_case from public.ddas_cases where id = p_case;
  v_dpm := private.allows('ddas.read.assigned', v_case.assigned_unit_id);
  return jsonb_build_object(
    'bodyCiphertext', v_case.body_ciphertext,
    -- Contact details stay with DPM and are not passed on to an ORMAWA.
    'contactCiphertext', case when v_dpm then (select address_ciphertext from public.ddas_private_contacts where case_id = p_case order by created_at desc limit 1) end,
    'files', (select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'path',u.object_path,'name',u.filename,'type',u.mime_type,'size',u.byte_size)),'[]'::jsonb)
      from public.ddas_requester_uploads u join storage.objects o on o.bucket_id='ddas-evidence' and o.name=u.object_path where u.case_id=p_case),
    'staffFiles', (select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'path',m.object_path,'name',m.original_filename,'type',m.mime_type,'size',m.byte_size,'by',p.display_name) order by a.created_at),'[]'::jsonb)
      from public.ddas_attachments a join public.media_assets m on m.id=a.asset_id and m.bucket='private-media' and m.deleted_at is null
      left join public.profiles p on p.id=m.uploaded_by where a.case_id=p_case),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('id',n.id,'body',n.body_ciphertext,'by',p.display_name,'ormawa',u.name,'createdAt',n.created_at) order by n.created_at),'[]'::jsonb)
      from public.ddas_internal_notes n left join public.profiles p on p.id=n.created_by left join public.ormawa_units u on u.id=n.ormawa_unit_id
      where n.case_id=p_case and n.deleted_at is null and (v_dpm or n.ormawa_unit_id = any(private.my_ormawa_units()))));
end $$;

create function private.ddas_staff_file_allowed(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.ddas_attachments a join public.media_assets m on m.id = a.asset_id
    where m.bucket = 'private-media' and m.object_path = p_path and private.can_read_ddas(a.case_id));
$$;
create policy ddas_staff_file_read on storage.objects for select to authenticated
using (bucket_id = 'private-media' and private.ddas_staff_file_allowed(name));

-- ---------------------------------------------------------------------------
-- 6. Portal data limited to what each account may see
-- ---------------------------------------------------------------------------
create or replace function public.get_admin_portal_snapshot()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_units uuid[] := private.my_units();
  v_ormawa uuid[] := private.my_ormawa_units();
  v_dpm boolean := private.is_dpm_member();
  v_content boolean := private.allows('content.read.all');
  v_iam boolean := private.allows('iam.read.all');
  v_comments boolean := private.allows('comments.moderate.all');
  v_audit boolean := private.allows('audit.read.all');
  v_ddas boolean := private.allows('ddas.read.assigned');
  v_ddas_units uuid[];
  v_ddas_ormawa uuid[];
begin
  if not private.has_active_admin_session() then raise exception 'UNAUTHORIZED'; end if;
  select coalesce(array_agg(x),'{}') into v_ddas_units from unnest(v_units) x where private.allows('ddas.read.assigned',x);
  select coalesce(array_agg(x),'{}') into v_ddas_ormawa from unnest(v_ormawa) x where private.allows('ddas.read.assigned',null,x);
  return jsonb_build_object(
    'me', (select jsonb_build_object(
      'id',p.id,'name',p.display_name,'email',p.email_normalized,'lastActiveAt',p.last_active_at,
      'roles',coalesce((select jsonb_agg(distinct r.key) from public.user_roles ur join public.roles r on r.id=ur.role_id
        where ur.profile_id=p.id and ur.deleted_at is null and ur.starts_at<=now() and (ur.ends_at is null or ur.ends_at>now())),'[]'::jsonb),
      'unitIds',to_jsonb(v_units),'ormawaUnitIds',to_jsonb(v_ormawa),
      'can',jsonb_build_object(
        'ddas', v_ddas or cardinality(v_ddas_units)>0 or cardinality(v_ddas_ormawa)>0,
        'ddasAll', private.allows('ddas.update.assigned'),
        'contentAll', private.allows('content.update.all'),
        'content', private.allows('content.update.all') or exists(select 1 from unnest(v_units) x where private.allows('content.update.unit',x)),
        'publish', private.allows('content.publish.all'),
        'approvals', private.allows('approval.read.all') or exists(select 1 from unnest(v_units) x where private.allows('approval.submit.unit',x)),
        'media', v_dpm and public.has_permission('media.create.all'),
        'comments', v_comments, 'iam', v_iam, 'audit', v_audit,
        'settings', private.allows('settings.update.all'),
        'superAdmin', private.has_active_role('super_admin',null),
        'ormawaPage', exists(select 1 from unnest(v_ormawa) x where private.allows('ormawa.update.own',null,x)))
    ) from public.profiles p where p.id=v_user),
    'periods', coalesce((select jsonb_agg(to_jsonb(x) order by x.is_current desc,x.starts_at desc) from (
      select id,name,slug,starts_at,ends_at,is_current,status from public.periods where deleted_at is null) x),'[]'::jsonb),
    'units', coalesce((select jsonb_agg(to_jsonb(x) order by x.sort_order,x.name) from (
      select id,period_id,parent_id,name,slug,code,description,unit_type,sort_order,status from public.dpm_units where deleted_at is null) x),'[]'::jsonb),
    'users', case when v_iam then coalesce((select jsonb_agg(to_jsonb(x) order by x.display_name) from (
      select p.id,p.display_name,p.email_normalized,p.status,p.last_active_at,
        coalesce((select jsonb_agg(jsonb_build_object('key',r.key,'name',r.name,'unitId',ur.unit_id,'ormawaUnitId',ur.ormawa_unit_id,'periodId',ur.period_id))
          from public.user_roles ur join public.roles r on r.id=ur.role_id
          where ur.profile_id=p.id and ur.deleted_at is null and ur.starts_at<=now() and (ur.ends_at is null or ur.ends_at>now())),'[]'::jsonb) roles
      from public.profiles p where p.deleted_at is null) x),'[]'::jsonb) else '[]'::jsonb end,
    'roles', case when v_iam then coalesce((select jsonb_agg(to_jsonb(x) order by x.name) from (
      select id,key,name,description,status from public.roles) x),'[]'::jsonb) else '[]'::jsonb end,
    'permissions', case when v_iam then coalesce((select jsonb_agg(to_jsonb(x) order by x.key) from (
      select p.id,p.key,p.description,p.risk_level,
        coalesce((select jsonb_object_agg(r.key,(rp.effect='allow')) from public.roles r
          left join public.role_permissions rp on rp.role_id=r.id and rp.permission_id=p.id),'{}'::jsonb) roles
      from public.permissions p) x),'[]'::jsonb) else '[]'::jsonb end,
    'contents', coalesce((select jsonb_agg(to_jsonb(x) order by x.updated_at desc) from (
      select c.id,c.title,c.slug,c.summary,c.body,c.status,c.featured,c.language,c.visibility,c.publish_at,c.published_at,
        c.created_at,c.updated_at,c.content_type_id,ct.key content_type,c.unit_id,u.name unit_name,c.organization_id
      from public.contents c left join public.content_types ct on ct.id=c.content_type_id
      left join public.dpm_units u on u.id=c.unit_id
      where c.deleted_at is null and (v_content or c.unit_id = any(v_units))) x),'[]'::jsonb),
    'contentTypes', coalesce((select jsonb_agg(to_jsonb(x) order by x.name) from (
      select id,key,name,route_pattern,status from public.content_types) x),'[]'::jsonb),
    'approvals', coalesce((select jsonb_agg(to_jsonb(x) order by (x.status='pending') desc,x.created_at desc) from (
      select a.id,a.resource_id content_id,c.title,c.summary,c.body,ct.key content_type,u.name unit_name,p.display_name requested_by,
        a.status,a.stage,a.decision_source,a.reason,a.created_at,a.decision_at,a.secretary_deadline_at,a.super_admin_deadline_at,
        (a.status='pending' and a.requested_by<>v_user and (
          (a.stage='secretary' and private.has_active_role('secretary',null) and private.allows('approval.decide.secretary'))
          or (a.stage='super_admin' and private.has_active_role('super_admin',null) and private.allows('approval.decide.super_admin')))) can_decide
      from public.approval_requests a join public.contents c on a.resource_type='content' and c.id=a.resource_id
      left join public.content_types ct on ct.id=c.content_type_id
      left join public.dpm_units u on u.id=a.unit_id left join public.profiles p on p.id=a.requested_by
      where private.allows('approval.read.all') or a.unit_id = any(v_units)
      order by a.created_at desc limit 100) x),'[]'::jsonb),
    'ddasCases', coalesce((select jsonb_agg(to_jsonb(x) order by x.submitted_at desc) from (
      select c.id,c.ticket_public_id,c.status,c.subject,c.priority,c.risk_class,
        c.assigned_unit_id,u.name assigned_unit,c.assigned_ormawa_unit_id,ou.name assigned_ormawa,
        c.submitted_at,c.updated_at,c.first_response_due_at,c.resolution_due_at,
        coalesce((select jsonb_agg(jsonb_build_object('state',t.state,'message',t.safe_message,'occurredAt',t.occurred_at) order by t.occurred_at)
          from public.ddas_public_timeline t where t.case_id=c.id),'[]'::jsonb) timeline
      from public.ddas_cases c left join public.dpm_units u on u.id=c.assigned_unit_id
      left join public.ormawa_units ou on ou.id=c.assigned_ormawa_unit_id
      where v_ddas or c.assigned_unit_id = any(v_ddas_units) or c.assigned_ormawa_unit_id = any(v_ddas_ormawa)) x),'[]'::jsonb),
    'comments', case when v_comments then coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select c.id,c.thread_id,c.parent_id,c.display_mode,c.display_name,c.body,c.status,c.created_at,c.updated_at,t.resource_type,t.resource_key,
        (select count(*) from public.comment_reports cr where cr.comment_id=c.id and cr.status='open') report_count
      from public.comments c join public.comment_threads t on t.id=c.thread_id) x),'[]'::jsonb) else '[]'::jsonb end,
    'notifications', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select id,type,title,message_safe,target_path,priority,read_at,created_at from public.notifications
      where recipient_id=v_user and (expires_at is null or expires_at>now()) order by created_at desc limit 200) x),'[]'::jsonb),
    'organizations', coalesce((select jsonb_agg(to_jsonb(x) order by x.sort_order,x.name) from (
      select o.id,o.period_id,o.type,o.name,o.slug,o.short_name,o.description,o.website_url,o.contact_public,o.status,o.sort_order,o.ormawa_unit_id,
        coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'profileId',m.profile_id,'name',coalesce(p.display_name,m.name_public),'position',m.position,'sortOrder',m.sort_order) order by m.sort_order)
          from public.organization_memberships m left join public.profiles p on p.id=m.profile_id where m.organization_id=o.id),'[]'::jsonb) members
      from public.organizations o where o.deleted_at is null and (v_dpm or o.ormawa_unit_id = any(v_ormawa))) x),'[]'::jsonb),
    'ormawaUnits', coalesce((select jsonb_agg(to_jsonb(x) order by x.name) from (
      select id,name,code,description,status from public.ormawa_units
      where deleted_at is null and (v_dpm or id = any(v_ormawa))) x),'[]'::jsonb),
    'media', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select id,bucket,object_path,original_filename,mime_type,byte_size,status,alt_default,caption_default,created_at
      from public.media_assets where deleted_at is null and (uploaded_by=v_user or (v_content and bucket='public-media'))) x),'[]'::jsonb),
    'settings', coalesce((select jsonb_object_agg(namespace||'.'||key,value) from public.settings
      where is_public or private.allows('settings.update.all')),'{}'::jsonb),
    'surveys', case when v_content then coalesce((select jsonb_agg(to_jsonb(x) order by x.is_open desc,x.created_at desc) from (
      select s.id,s.title,s.slug,s.status,s.opens_at,s.closes_at,s.result_visibility,s.created_at,
        (s.status='active' and (s.closes_at is null or s.closes_at>now())) is_open,
        (select count(*) from public.survey_responses r where r.survey_id=s.id) response_count,
        coalesce((select jsonb_agg(jsonb_build_object('option',o.value,'count',(select count(*) from public.survey_responses r
          where r.survey_id=s.id and r.response_ciphertext=jsonb_build_object('option',o.value)::text)) order by o.ordinality)
          from jsonb_array_elements_text(s.form_schema->'options') with ordinality o(value,ordinality)),'[]'::jsonb) results
      from public.surveys s) x),'[]'::jsonb) else '[]'::jsonb end,
    'audit', case when v_audit then coalesce((select jsonb_agg(to_jsonb(x) order by x.occurred_at desc) from (
      select a.id,a.occurred_at,a.actor_profile_id,p.display_name actor_name,a.actor_type,a.action,a.target_type,a.target_id,a.result,a.reason
      from public.audit_events a left join public.profiles p on p.id=a.actor_profile_id order by a.occurred_at desc limit 100) x),'[]'::jsonb) else '[]'::jsonb end
  );
end $$;

-- ---------------------------------------------------------------------------
-- 7. Portal actions
-- ---------------------------------------------------------------------------
create or replace function public.admin_portal_action(p_action text, p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_id uuid := nullif(p_payload->>'id','')::uuid;
  v_role uuid;
  v_permission uuid;
  v_unit uuid;
  v_ormawa uuid;
  v_status public.ddas_status;
  v_next public.content_status;
  v_case public.ddas_cases%rowtype;
  v_content public.contents%rowtype;
  v_timeline uuid;
  v_message text := nullif(trim(coalesce(p_payload->>'message','')),'');
  v_dpm boolean;
  v_names text;
begin
  if not private.has_active_admin_session() then raise exception 'UNAUTHORIZED'; end if;

  if p_action like 'ddas.%' then
    select * into v_case from public.ddas_cases where id = v_id for update;
    if not found then raise exception 'NOT_FOUND'; end if;
    if not private.allows('ddas.update.assigned',v_case.assigned_unit_id,v_case.assigned_ormawa_unit_id) then raise exception 'FORBIDDEN'; end if;
    -- An ORMAWA works on the case; assigning, rejecting, closing, and reopening stay with DPM.
    v_dpm := private.allows('ddas.update.assigned',v_case.assigned_unit_id);
    if length(v_message) > 20000 then raise exception 'MESSAGE_TOO_LONG'; end if;
  end if;

  case p_action
    when 'notification.mark_read' then
      update public.notifications set read_at=coalesce(read_at,now()) where id=v_id and recipient_id=v_user;
      if not found then raise exception 'NOT_FOUND'; end if;
      return jsonb_build_object('ok',true,'id',v_id);
    when 'notification.mark_all_read' then
      update public.notifications set read_at=now() where recipient_id=v_user and read_at is null;
      return jsonb_build_object('ok',true);

    when 'setting.save' then
      if not private.allows('settings.update.all') then raise exception 'FORBIDDEN'; end if;
      insert into public.settings(namespace,key,value,is_public,updated_by)
      values(p_payload->>'namespace',p_payload->>'key',coalesce(p_payload->'value','{}'::jsonb),coalesce((p_payload->>'isPublic')::boolean,false),v_user)
      on conflict(namespace,key) do update set value=excluded.value,is_public=excluded.is_public,updated_by=v_user,updated_at=now();

    when 'permission.set' then
      if not private.allows('iam.update.all') then raise exception 'FORBIDDEN'; end if;
      select id into v_role from public.roles where key=p_payload->>'roleKey';
      select id into v_permission from public.permissions where key=p_payload->>'permissionKey';
      if v_role is null or v_permission is null then raise exception 'NOT_FOUND'; end if;
      if coalesce((p_payload->>'allowed')::boolean,false) then
        insert into public.role_permissions(role_id,permission_id,effect) values(v_role,v_permission,'allow')
        on conflict(role_id,permission_id) do update set effect='allow';
      else
        delete from public.role_permissions where role_id=v_role and permission_id=v_permission;
      end if;

    when 'ddas.status' then
      v_status := (p_payload->>'status')::public.ddas_status;
      if v_status = 'assigned' or not public.valid_ddas_transition(v_case.status,v_status) then raise exception 'INVALID_TRANSITION'; end if;
      if not v_dpm and v_status in ('rejected_out_of_scope','closed','reopened') then raise exception 'DPM_ONLY'; end if;
      update public.ddas_cases set status=v_status,updated_at=now(),
        resolved_at=case when v_status='resolved' then now() when v_status='reopened' then null else resolved_at end,
        closed_at=case when v_status='closed' then now() when v_status='reopened' then null else closed_at end
      where id=v_id;
      insert into public.ddas_public_timeline(case_id,state,safe_message,created_by,published_at)
      values(v_id,v_status,coalesce(v_message,'Status aspirasi diperbarui oleh DPM FIPP UNIMA.'),v_user,now()) returning id into v_timeline;
      insert into public.ddas_case_events(case_id,from_status,to_status,actor_id,reason,public_timeline_id,request_id)
      values(v_id,v_case.status,v_status,v_user,'Diubah melalui Portal Admin',v_timeline,gen_random_uuid());

    when 'ddas.assign' then
      if v_case.status in ('resolved','closed','rejected_out_of_scope') then raise exception 'CASE_CLOSED'; end if;
      v_unit := case when p_payload ? 'unitId' then nullif(p_payload->>'unitId','')::uuid else v_case.assigned_unit_id end;
      v_ormawa := case when p_payload ? 'ormawaUnitId' then nullif(p_payload->>'ormawaUnitId','')::uuid else v_case.assigned_ormawa_unit_id end;
      if not v_dpm or (v_unit is distinct from v_case.assigned_unit_id and not private.allows('ddas.update.assigned')) then raise exception 'DPM_ONLY'; end if;
      if v_unit is null and v_ormawa is null then raise exception 'HANDLER_REQUIRED'; end if;
      if v_unit is not distinct from v_case.assigned_unit_id and v_ormawa is not distinct from v_case.assigned_ormawa_unit_id then raise exception 'NOTHING_CHANGED'; end if;
      if v_unit is not null and not exists(select 1 from public.dpm_units where id=v_unit and status='active' and deleted_at is null)
        or v_ormawa is not null and not exists(select 1 from public.ormawa_units where id=v_ormawa and status='active' and deleted_at is null) then
        raise exception 'INVALID_HANDLER';
      end if;
      -- Work that has started keeps its status; only a waiting case moves to "assigned".
      v_status := case when v_case.status in ('received','triaged','reopened') then 'assigned' else v_case.status end;
      update public.ddas_cases set assigned_unit_id=v_unit,assigned_ormawa_unit_id=v_ormawa,status=v_status,updated_at=now() where id=v_id;
      if v_unit is distinct from v_case.assigned_unit_id then
        update public.ddas_assignments set ended_at=now() where case_id=v_id and unit_id is not null and ended_at is null;
        if v_unit is not null then
          insert into public.ddas_assignments(case_id,unit_id,assigned_by,reason,is_primary)
          values(v_id,v_unit,v_user,'Ditugaskan melalui Portal Admin',true);
        end if;
      end if;
      if v_ormawa is distinct from v_case.assigned_ormawa_unit_id then
        update public.ddas_assignments set ended_at=now() where case_id=v_id and ormawa_unit_id is not null and ended_at is null;
        if v_ormawa is not null then
          insert into public.ddas_assignments(case_id,ormawa_unit_id,assigned_by,reason,is_primary)
          values(v_id,v_ormawa,v_user,'Diteruskan melalui Portal Admin',false);
        end if;
      end if;
      select string_agg(x.name,' dan ' order by x.position) into v_names from (
        select name,1 position from public.dpm_units where id=v_unit
        union all select name,2 from public.ormawa_units where id=v_ormawa) x;
      insert into public.ddas_public_timeline(case_id,state,safe_message,created_by,published_at)
      values(v_id,v_status,'Aspirasi Anda kini ditangani oleh '||v_names||'.',v_user,now()) returning id into v_timeline;
      if v_status is distinct from v_case.status then
        insert into public.ddas_case_events(case_id,from_status,to_status,actor_id,reason,public_timeline_id,request_id)
        values(v_id,v_case.status,v_status,v_user,'Diteruskan melalui Portal Admin',v_timeline,gen_random_uuid());
      end if;

    when 'ddas.public_update' then
      if v_message is null then raise exception 'MESSAGE_REQUIRED'; end if;
      insert into public.ddas_public_timeline(case_id,state,safe_message,created_by,published_at)
      values(v_id,v_case.status,v_message,v_user,now());

    when 'ddas.internal_note' then
      if v_message is null then raise exception 'MESSAGE_REQUIRED'; end if;
      insert into public.ddas_internal_notes(case_id,body_ciphertext,created_by,classification,ormawa_unit_id)
      values(v_id,v_message,v_user,'confidential',case when not v_dpm then v_case.assigned_ormawa_unit_id end);

    when 'ddas.attach' then
      if not exists(select 1 from public.media_assets where id=(p_payload->>'assetId')::uuid and uploaded_by=v_user
        and bucket='private-media' and deleted_at is null) then raise exception 'INVALID_ASSET'; end if;
      insert into public.ddas_attachments(case_id,asset_id,visibility,uploaded_by_type,scan_status)
      values(v_id,(p_payload->>'assetId')::uuid,'internal','staff','pending');

    when 'content.save' then
      v_unit := nullif(p_payload->>'unitId','')::uuid;
      v_next := coalesce((p_payload->>'status')::public.content_status,'draft');
      if v_id is not null then
        select * into v_content from public.contents where id=v_id and deleted_at is null for update;
        if not found then raise exception 'NOT_FOUND'; end if;
      end if;
      if not private.allows('content.update.all') and not (
        v_unit is not null and private.allows('content.update.unit',v_unit)
        and (v_id is null or (v_content.unit_id is not null and private.allows('content.update.unit',v_content.unit_id)))) then
        raise exception 'FORBIDDEN';
      end if;
      if not private.allows('content.publish.all') then
        if v_next <> 'draft' then raise exception 'APPROVAL_REQUIRED'; end if;
        if v_content.status = 'in_review' then raise exception 'IN_REVIEW'; end if;
      end if;
      if v_id is null then
        insert into public.contents(title,slug,summary,body,status,content_type_id,unit_id,author_id,language,visibility,published_at)
        values(p_payload->>'title',p_payload->>'slug',coalesce(p_payload->>'summary',''),coalesce(p_payload->'body','{"schemaVersion":1,"blocks":[]}'::jsonb),
          v_next,nullif(p_payload->>'contentTypeId','')::uuid,v_unit,v_user,
          coalesce(p_payload->>'language','id'),coalesce(p_payload->>'visibility','public'),case when v_next='published' then now() end)
        returning id into v_id;
      else
        update public.contents set title=p_payload->>'title',slug=p_payload->>'slug',summary=coalesce(p_payload->>'summary',''),
          body=coalesce(p_payload->'body',body),status=v_next,
          content_type_id=coalesce(nullif(p_payload->>'contentTypeId','')::uuid,content_type_id),unit_id=v_unit,
          language=coalesce(p_payload->>'language',language),visibility=coalesce(p_payload->>'visibility',visibility),updated_at=now(),
          published_at=case when v_next='published' then coalesce(published_at,now()) else published_at end
        where id=v_id;
        -- A publisher who settles the text directly also settles its open request.
        update public.approval_requests set status='cancelled',stage='completed',decision_at=now()
        where resource_type='content' and resource_id=v_id and status='pending';
      end if;

    when 'content.delete' then
      select * into v_content from public.contents where id=v_id and deleted_at is null for update;
      if not found then raise exception 'NOT_FOUND'; end if;
      if not private.allows('content.update.all') and not (v_content.unit_id is not null and v_content.status in ('draft','changes_requested')
        and private.allows('content.update.unit',v_content.unit_id)) then raise exception 'FORBIDDEN'; end if;
      update public.contents set deleted_at=now(),updated_at=now() where id=v_id;
      update public.approval_requests set status='cancelled',stage='completed',decision_at=now()
      where resource_type='content' and resource_id=v_id and status='pending';

    when 'approval.submit' then
      select * into v_content from public.contents where id=v_id and deleted_at is null for update;
      if not found or v_content.unit_id is null then raise exception 'NOT_FOUND'; end if;
      if v_content.status not in ('draft','changes_requested') then raise exception 'IN_REVIEW'; end if;
      if not private.allows('approval.submit.unit',v_content.unit_id) then raise exception 'FORBIDDEN'; end if;
      perform public.submit_organization_unit_approval('publish','content',v_id,v_content.unit_id,v_message);
      return jsonb_build_object('ok',true,'id',v_id);

    when 'approval.decide' then
      if p_payload->>'decision' = 'changes_requested' and v_message is null then raise exception 'MESSAGE_REQUIRED'; end if;
      perform public.decide_approval_request(v_id,p_payload->>'decision',v_message);
      return jsonb_build_object('ok',true,'id',v_id);

    when 'survey.save','survey.close','survey.reopen' then
      if not private.allows('content.update.all') then raise exception 'FORBIDDEN'; end if;
      if p_action <> 'survey.close' then
        perform pg_advisory_xact_lock(hashtextextended('dpm-survey-limit',0));
        if (select count(*) from public.surveys where status='active' and (closes_at is null or closes_at>now())) >= 10 then raise exception 'SURVEY_LIMIT'; end if;
      end if;
      if p_action = 'survey.save' then
        if (p_payload->>'closesAt')::timestamptz <= now() then raise exception 'INVALID_CLOSE_DATE'; end if;
        insert into public.surveys(title,slug,form_schema,status,opens_at,closes_at,result_visibility)
        values(trim(p_payload->>'title'),trim(p_payload->>'slug'),jsonb_build_object('type','single-choice','options',coalesce(p_payload->'options','[]'::jsonb)),
          'active',now(),nullif(p_payload->>'closesAt','')::timestamptz,'aggregate') returning id into v_id;
      elsif p_action = 'survey.close' then
        update public.surveys set status='inactive',closes_at=greatest(now(),opens_at+interval '1 second'),updated_at=now() where id=v_id and status='active';
        if not found then raise exception 'NOT_FOUND'; end if;
      else
        update public.surveys set status='active',closes_at=null,updated_at=now()
        where id=v_id and (status='inactive' or closes_at<=now());
        if not found then raise exception 'NOT_FOUND'; end if;
      end if;

    when 'permission.create' then
      if not private.allows('iam.update.all') then raise exception 'FORBIDDEN'; end if;
      insert into public.permissions(key,resource,action,scope_kind,description,risk_level)
      values(trim(p_payload->>'key'),trim(p_payload->>'resource'),trim(p_payload->>'action'),coalesce(p_payload->>'scopeKind','all'),trim(p_payload->>'description'),coalesce(p_payload->>'riskLevel','normal'))
      returning id into v_id;

    else raise exception 'UNKNOWN_ACTION';
  end case;

  perform public.append_audit_event('user',p_action,split_part(p_action,'.',1),v_id,'{}','success',null,gen_random_uuid());
  return jsonb_build_object('ok',true,'id',v_id);
end $$;

-- Its actions moved into admin_portal_action. The old name stays callable for a
-- site version that is still running during deployment.
create or replace function public.admin_portal_extended_action(p_action text, p_payload jsonb default '{}'::jsonb)
returns jsonb language sql security definer set search_path = '' as $$
  select public.admin_portal_action(p_action,p_payload);
$$;

-- ---------------------------------------------------------------------------
-- 8. ORMAWA pages: Super Admin edits all, an ORMAWA account edits its own
-- ---------------------------------------------------------------------------
create or replace function private.manage_admin_directory(p_action text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := nullif(p_payload->>'id','')::uuid;
  v_super boolean := private.has_active_role('super_admin',null);
  v_ormawa uuid;
  v_slug text := p_payload->>'slug';
  v_contact jsonb := coalesce(p_payload->'contact','{}'::jsonb);
begin
  if not private.has_active_admin_session() or not (v_super or p_action = 'organization.save') then raise exception 'SUPER_ADMIN_REQUIRED'; end if;
  if p_action = 'period.activate' then
    perform pg_advisory_xact_lock(hashtextextended('dpm-active-period',0));
    if not exists(select 1 from public.periods where id=v_id and deleted_at is null) then raise exception 'PERIOD_NOT_FOUND'; end if;
    update public.periods set is_current=false,updated_at=now() where is_current;
    update public.periods set is_current=true,status='active',effective_at=coalesce(effective_at,now()),updated_at=now() where id=v_id;
  elsif p_action = 'period.create' then
    if length(trim(coalesce(p_payload->>'name',''))) not between 3 and 120 then raise exception 'INVALID_NAME'; end if;
    insert into public.periods(name,slug,starts_at,ends_at,status)
      values(trim(p_payload->>'name'),p_payload->>'slug',(p_payload->>'startsAt')::timestamptz,(p_payload->>'endsAt')::timestamptz,'planned') returning id into v_id;
  elsif p_action = 'organization.save' then
    if v_super then
      v_ormawa := nullif(p_payload->>'ormawaUnitId','')::uuid;
    else
      -- The page is found from the account, never from the request.
      select x into v_ormawa from unnest(private.my_ormawa_units()) x where private.allows('ormawa.update.own',null,x) limit 1;
      if v_ormawa is null then raise exception 'SUPER_ADMIN_REQUIRED'; end if;
      v_id := null;
      select id,slug into v_id,v_slug from public.organizations where ormawa_unit_id=v_ormawa and deleted_at is null;
    end if;
    if length(trim(coalesce(p_payload->>'name',''))) not between 3 and 180
      or coalesce(v_slug,'') !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      or length(coalesce(p_payload->>'description','')) > 20000 then raise exception 'INVALID_ORGANIZATION'; end if;
    if coalesce(v_contact->>'logo','') !~ '^($|/[^/]|https://)'
      or exists(select 1 from jsonb_array_elements(case when jsonb_typeof(v_contact->'media')='array' then v_contact->'media' else '[]'::jsonb end) m
        where coalesce(m->>'url','/') !~ '^(/[^/]?|https://)') then raise exception 'INVALID_LINK'; end if;
    if v_id is null then
      insert into public.organizations(name,slug,short_name,description,type,status,contact_public,ormawa_unit_id)
        values(trim(p_payload->>'name'),v_slug,p_payload->>'shortName',coalesce(p_payload->>'description',''),'ormawa','active',v_contact,v_ormawa) returning id into v_id;
    else
      update public.organizations set name=trim(p_payload->>'name'),slug=v_slug,short_name=p_payload->>'shortName',
        description=coalesce(p_payload->>'description',''),contact_public=coalesce(contact_public,'{}')||v_contact,
        ormawa_unit_id=case when v_super and p_payload ? 'ormawaUnitId' then v_ormawa else ormawa_unit_id end,updated_at=now()
      where id=v_id and deleted_at is null;
      if not found then raise exception 'ORGANIZATION_NOT_FOUND'; end if;
    end if;
  else raise exception 'INVALID_ACTION'; end if;
  perform public.append_audit_event('user',p_action,case when p_action='organization.save' then 'organization' else 'period' end,v_id,'{}','success',null,gen_random_uuid());
  return jsonb_build_object('ok',true,'id',v_id);
end $$;

-- ---------------------------------------------------------------------------
-- 9. Who may call what
-- ---------------------------------------------------------------------------
revoke all on function private.profile_allows(uuid,text,uuid,uuid), private.allows(text,uuid,uuid), private.holders(text,uuid,uuid),
  private.role_holders(text), private.my_units(), private.my_ormawa_units(), private.is_dpm_member(),
  private.notify(uuid[],text,text,text,text,text), private.queue_admin_push(), private.queue_reporter_update(), private.queue_reporter_receipt(),
  private.notify_new_case(), private.notify_assignment(), private.notify_case_event(), private.notify_note(),
  private.notify_comment_report(), private.notify_approval(), private.ddas_staff_file_allowed(text),
  private.apply_content_approval_result(uuid,text,uuid,text,text,uuid)
from public, anon, authenticated;
grant execute on function private.ddas_staff_file_allowed(text) to authenticated;
revoke all on function public.save_push_subscription(text,text,text,text,text), public.remove_push_subscription(text,boolean) from public;
grant execute on function public.save_push_subscription(text,text,text,text,text), public.remove_push_subscription(text,boolean) to anon, authenticated;
revoke all on function public.claim_deliveries(text[],integer), public.finish_delivery(uuid,text,text), public.stop_reporter_email(uuid) from public, anon, authenticated;
grant execute on function public.claim_deliveries(text[],integer), public.finish_delivery(uuid,text,text), public.stop_reporter_email(uuid) to service_role;

notify pgrst, 'reload schema';
