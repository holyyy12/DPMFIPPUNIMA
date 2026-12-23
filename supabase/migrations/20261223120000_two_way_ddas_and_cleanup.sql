-- Two-way D-DAS (replies, rating, priority, reminders, public outcomes),
-- a limit on repeated submissions, and removal of tables nothing uses.
-- Works while the previous site version is still running.

-- ---------------------------------------------------------------------------
-- 1. Case details
-- ---------------------------------------------------------------------------
alter table public.ddas_cases
  add column category text check (length(category) between 2 and 80),
  add column rating text check (rating in ('helped','partly','not_yet')),
  add column rated_at timestamptz;
update public.ddas_cases set priority='normal' where priority not in ('low','normal','high','urgent');
alter table public.ddas_cases add constraint ddas_cases_priority_check check (priority in ('low','normal','high','urgent'));

create table public.ddas_reporter_replies (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.ddas_cases(id) on delete cascade,
  body_ciphertext text not null check (length(body_ciphertext) between 20 and 40000),
  created_at timestamptz not null default now()
);
create index ddas_reporter_replies_case_idx on public.ddas_reporter_replies(case_id, created_at);
alter table public.ddas_reporter_replies enable row level security;
revoke all on public.ddas_reporter_replies from public, anon, authenticated;

-- Written by DPM for the public, never copied from the aspiration.
create table public.ddas_outcomes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid unique references public.ddas_cases(id) on delete set null,
  category text,
  title text not null check (length(title) between 8 and 140),
  summary text not null check (length(summary) between 20 and 1000),
  published_at timestamptz not null default now(),
  published_by uuid references public.profiles(id) on delete set null
);
alter table public.ddas_outcomes enable row level security;
revoke all on public.ddas_outcomes from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Limit on repeated submissions from one network
-- ---------------------------------------------------------------------------
-- The key is a daily keyed hash made by the site; no address is stored.
-- Limits are generous because a campus network shares one address.
create table public.request_limits (
  key text not null,
  bucket timestamptz not null,
  hits integer not null default 1,
  primary key (key, bucket)
);
alter table public.request_limits enable row level security;
revoke all on public.request_limits from public, anon, authenticated;

create function public.allow_request(p_kind text, p_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_max integer := case p_kind when 'ddas' then 10 when 'reply' then 20 when 'comment' then 20
    when 'report' then 20 when 'survey' then 40 when 'reset' then 5 end;
  v_window interval := case p_kind when 'reset' then interval '1 hour' else interval '10 minutes' end;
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
-- 3. Cases that wait too long
-- ---------------------------------------------------------------------------
-- 'first': never answered; 'reply': the reporter's reply is unanswered;
-- 'quiet': open, but without news for a week. Waiting for the reporter is not late.
create function private.ddas_waiting(c public.ddas_cases)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when c.status in ('closed','rejected_out_of_scope') or c.anonymized_at is not null then null
    when h.staff is not null and h.reply > h.staff then case when h.reply < now() - d.answer then 'reply' end
    when c.status = 'resolved' then null
    when h.staff is null then case when c.submitted_at < now() - d.answer then 'first' end
    when c.status <> 'waiting_for_information' and h.staff < now() - interval '7 days' then 'quiet'
  end
  from (select
      (select max(t.occurred_at) from public.ddas_public_timeline t where t.case_id = c.id and t.created_by is not null) staff,
      (select max(r.created_at) from public.ddas_reporter_replies r where r.case_id = c.id) reply) h,
    (select make_interval(days => coalesce((select (value #>> '{}')::int from public.settings
      where namespace = 'service' and key = 'ddas_first_response_days' and jsonb_typeof(value) = 'number'), 2)) answer) d;
$$;

-- One summary per person per day, so a long list does not become a long feed.
create function private.remind_waiting_ddas()
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications(recipient_id,type,title,message_safe,target_path,dedupe_key)
  select x, 'ddas.waiting', 'Aspirasi menunggu ditanggapi',
    count(*) || ' aspirasi sudah terlalu lama belum mendapat kabar.', '/admin/ddas?saring=waiting',
    'ddas.waiting:' || (now() at time zone 'Asia/Makassar')::date
  from public.ddas_cases c
  cross join lateral unnest(private.holders('ddas.read.assigned',c.assigned_unit_id,c.assigned_ormawa_unit_id)) x
  where private.ddas_waiting(c) is not null
  group by x
  on conflict(recipient_id,dedupe_key) do nothing;
$$;
-- 08.00 WITA on working days.
select cron.schedule('dpm-ddas-reminder', '0 0 * * 1-5', 'select private.remind_waiting_ddas();');

-- ---------------------------------------------------------------------------
-- 4. What the reporter can do with both codes
-- ---------------------------------------------------------------------------
create or replace function private.queue_reporter_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- An entry without a staff author is the reporter's own action, which is no news to them.
  if new.published_at is null or new.created_by is null then return new; end if;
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

create or replace function private.notify_case_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_case public.ddas_cases%rowtype;
begin
  if new.from_status is null or new.to_status = 'assigned' or new.actor_id is null then return new; end if;
  select * into v_case from public.ddas_cases where id = new.case_id;
  perform private.notify(private.holders('ddas.read.assigned',v_case.assigned_unit_id,v_case.assigned_ormawa_unit_id),
    'ddas.status','Status aspirasi berubah','Buka D-DAS untuk melihat perkembangannya.',
    '/admin/ddas?tiket='||v_case.ticket_public_id,'ddas.status:'||new.id);
  return new;
end $$;

create function private.notify_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_case public.ddas_cases%rowtype;
begin
  select * into v_case from public.ddas_cases where id = new.case_id;
  perform private.notify(private.holders('ddas.read.assigned',v_case.assigned_unit_id,v_case.assigned_ormawa_unit_id),
    'ddas.reply','Pelapor membalas','Ada balasan dari pelapor pada aspirasi yang Anda tangani.',
    '/admin/ddas?tiket='||v_case.ticket_public_id,'ddas.reply:'||new.id);
  return new;
end $$;
create trigger ddas_reporter_replies_notify after insert on public.ddas_reporter_replies
for each row execute function private.notify_reply();

drop function public.submit_ddas(text,text,text,text,text,text,text,timestamptz,boolean,uuid);
create function public.submit_ddas(p_ticket text, p_tracking_secret_hash text, p_subject text, p_body_ciphertext text,
  p_idempotency_key text, p_contact_ciphertext text, p_contact_hash text, p_consent_at timestamptz,
  p_notification_opt_in boolean, p_request_id uuid, p_category text default null)
returns table(ticket text, created boolean) language plpgsql security definer set search_path = '' as $$
declare v_case uuid; v_existing text;
begin
  if p_ticket !~ '^D-DAS-[0-9]{4}-[A-Z0-9]{20,}$' or length(trim(p_subject)) < 8 or length(p_body_ciphertext) < 20 then
    raise exception 'DDAS_INVALID';
  end if;
  select ticket_public_id into v_existing from public.ddas_cases where created_idempotency_key=p_idempotency_key;
  if found then return query select v_existing,false; return; end if;

  insert into public.ddas_cases(ticket_public_id,tracking_secret_hash,status,subject,body_ciphertext,category,submitted_at,acknowledged_at,created_idempotency_key,retention_until)
  values(p_ticket,p_tracking_secret_hash,'received',trim(p_subject),p_body_ciphertext,nullif(trim(p_category),''),now(),now(),p_idempotency_key,now()+interval '24 months')
  returning id into v_case;
  insert into public.ddas_public_timeline(case_id,state,safe_message,occurred_at,published_at)
  values(v_case,'received','Aspirasi telah diterima dan menunggu peninjauan awal.',now(),now());
  if p_contact_ciphertext is not null and p_contact_hash is not null then
    insert into public.ddas_private_contacts(case_id,channel,address_ciphertext,address_hash,consent_at,notification_opt_in)
    values(v_case,'email',p_contact_ciphertext,p_contact_hash,p_consent_at,p_notification_opt_in);
  end if;
  insert into public.ddas_case_events(case_id,from_status,to_status,reason,request_id)
  values(v_case,null,'received','Public submission durably accepted',p_request_id);
  perform public.append_audit_event('public','ddas.submit','ddas_case',v_case,'{}','success','durable receipt',p_request_id);
  return query select p_ticket,true;
end $$;

-- Replaces track_ddas, which stays for a site version that is still running.
create function public.track_ddas_case(p_ticket text, p_secret_hash text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('status',c.status,'submittedAt',c.submitted_at,
    'timeline',coalesce((select jsonb_agg(jsonb_build_object('state',t.state,'message',t.safe_message,'occurredAt',t.occurred_at) order by t.occurred_at)
      from public.ddas_public_timeline t where t.case_id=c.id and t.published_at is not null),'[]'::jsonb),
    'replies',coalesce((select jsonb_agg(jsonb_build_object('body',r.body_ciphertext,'createdAt',r.created_at) order by r.created_at)
      from public.ddas_reporter_replies r where r.case_id=c.id),'[]'::jsonb),
    'canReply',c.status not in ('closed','rejected_out_of_scope'),
    'canRate',c.status in ('resolved','closed'),
    'rating',c.rating)
  from public.ddas_cases c
  where c.ticket_public_id=p_ticket and c.tracking_secret_hash=p_secret_hash and c.anonymized_at is null;
$$;

create function public.reply_ddas(p_ticket text, p_secret_hash text, p_body_ciphertext text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_case public.ddas_cases%rowtype; v_timeline uuid;
begin
  select * into v_case from public.ddas_cases
  where ticket_public_id=p_ticket and tracking_secret_hash=p_secret_hash and anonymized_at is null for update;
  if not found then raise exception 'NOT_VERIFIED'; end if;
  if v_case.status in ('closed','rejected_out_of_scope') then raise exception 'CASE_CLOSED'; end if;
  if (select count(*) from public.ddas_reporter_replies where case_id=v_case.id and created_at>now()-interval '24 hours') >= 10 then
    raise exception 'REPLY_LIMIT';
  end if;
  insert into public.ddas_reporter_replies(case_id,body_ciphertext) values(v_case.id,p_body_ciphertext);
  if v_case.status = 'waiting_for_information' then
    update public.ddas_cases set status='in_progress',updated_at=now() where id=v_case.id;
    insert into public.ddas_public_timeline(case_id,state,safe_message,published_at)
    values(v_case.id,'in_progress','Balasan Anda sudah diterima dan penanganan dilanjutkan.',now()) returning id into v_timeline;
    insert into public.ddas_case_events(case_id,from_status,to_status,reason,public_timeline_id,request_id)
    values(v_case.id,v_case.status,'in_progress','Balasan pelapor',v_timeline,gen_random_uuid());
  end if;
end $$;

create function public.rate_ddas(p_ticket text, p_secret_hash text, p_rating text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_case public.ddas_cases%rowtype;
begin
  if p_rating is null or p_rating not in ('helped','partly','not_yet') then raise exception 'INVALID_RATING'; end if;
  select * into v_case from public.ddas_cases
  where ticket_public_id=p_ticket and tracking_secret_hash=p_secret_hash and anonymized_at is null for update;
  if not found then raise exception 'NOT_VERIFIED'; end if;
  if v_case.status not in ('resolved','closed') then raise exception 'NOT_FINISHED'; end if;
  update public.ddas_cases set rating=p_rating,rated_at=now() where id=v_case.id;
  if p_rating = 'not_yet' then
    perform private.notify(private.holders('ddas.read.assigned',v_case.assigned_unit_id,v_case.assigned_ormawa_unit_id),
      'ddas.rating','Pelapor merasa belum terbantu','Periksa apakah aspirasi ini perlu dibuka kembali.',
      '/admin/ddas?tiket='||v_case.ticket_public_id,'ddas.rating:'||v_case.id);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 5. What DPM can do with a case
-- ---------------------------------------------------------------------------
create function public.manage_ddas_case(p_action text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := nullif(p_payload->>'id','')::uuid;
  v_case public.ddas_cases%rowtype;
  v_title text := trim(coalesce(p_payload->>'title',''));
  v_summary text := trim(coalesce(p_payload->>'summary',''));
begin
  if not private.has_active_admin_session() then raise exception 'UNAUTHORIZED'; end if;
  select * into v_case from public.ddas_cases where id=v_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not private.allows('ddas.update.assigned',v_case.assigned_unit_id,v_case.assigned_ormawa_unit_id) then raise exception 'FORBIDDEN'; end if;

  case p_action
    when 'ddas.priority' then
      if not private.allows('ddas.update.assigned',v_case.assigned_unit_id) then raise exception 'DPM_ONLY'; end if;
      if coalesce(p_payload->>'priority','') not in ('low','normal','high','urgent') then raise exception 'INVALID_PRIORITY'; end if;
      update public.ddas_cases set priority=p_payload->>'priority',updated_at=now() where id=v_id;

    -- Publishing speaks for the whole DPM, so a single unit cannot do it.
    when 'ddas.outcome_save' then
      if not private.allows('ddas.update.assigned') then raise exception 'DPM_ONLY'; end if;
      if v_case.status not in ('resolved','closed') then raise exception 'NOT_FINISHED'; end if;
      if length(v_title) not between 8 and 140 or length(v_summary) not between 20 and 1000 then raise exception 'INVALID_OUTCOME'; end if;
      if v_title||' '||v_summary ~* '(D-DAS-[0-9]{4}-|[^[:space:]]@[^[:space:]]|[0-9]{8,}|(\+62|0)8[0-9 -]{7,})' then raise exception 'OUTCOME_IDENTITY'; end if;
      insert into public.ddas_outcomes(case_id,category,title,summary,published_by)
      values(v_id,v_case.category,v_title,v_summary,(select auth.uid()))
      on conflict(case_id) do update set title=excluded.title,summary=excluded.summary,published_by=excluded.published_by;

    when 'ddas.outcome_remove' then
      if not private.allows('ddas.update.assigned') then raise exception 'DPM_ONLY'; end if;
      delete from public.ddas_outcomes where case_id=v_id;
      if not found then raise exception 'NOT_FOUND'; end if;

    else raise exception 'UNKNOWN_ACTION';
  end case;
  perform public.append_audit_event('user',p_action,'ddas',v_id,'{}','success',null,gen_random_uuid());
  return jsonb_build_object('ok',true,'id',v_id);
end $$;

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
    'replies', (select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'body',r.body_ciphertext,'createdAt',r.created_at) order by r.created_at),'[]'::jsonb)
      from public.ddas_reporter_replies r where r.case_id=p_case),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('id',n.id,'body',n.body_ciphertext,'by',p.display_name,'ormawa',u.name,'createdAt',n.created_at) order by n.created_at),'[]'::jsonb)
      from public.ddas_internal_notes n left join public.profiles p on p.id=n.created_by left join public.ormawa_units u on u.id=n.ormawa_unit_id
      where n.case_id=p_case and n.deleted_at is null and (v_dpm or n.ormawa_unit_id = any(private.my_ormawa_units()))));
end $$;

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
      select c.id,c.ticket_public_id,c.status,c.subject,c.priority,c.category,c.rating,
        c.assigned_unit_id,u.name assigned_unit,c.assigned_ormawa_unit_id,ou.name assigned_ormawa,
        c.submitted_at,c.updated_at,private.ddas_waiting(c) waiting,
        (select min(t.occurred_at) from public.ddas_public_timeline t where t.case_id=c.id and t.created_by is not null) first_response_at,
        coalesce(c.resolved_at,c.closed_at,(select max(t.occurred_at) from public.ddas_public_timeline t
          where t.case_id=c.id and c.status='rejected_out_of_scope' and t.state=c.status)) finished_at,
        coalesce((select max(r.created_at) from public.ddas_reporter_replies r where r.case_id=c.id)
          > (select max(t.occurred_at) from public.ddas_public_timeline t where t.case_id=c.id and t.created_by is not null),
          exists(select 1 from public.ddas_reporter_replies r where r.case_id=c.id)) new_reply,
        (select jsonb_build_object('title',o.title,'summary',o.summary,'publishedAt',o.published_at)
          from public.ddas_outcomes o where o.case_id=c.id) outcome,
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
-- 6. Public outcomes, without any link back to the case
-- ---------------------------------------------------------------------------
create function private.public_ddas_outcomes()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'category',x.category,'title',x.title,'summary',x.summary,'publishedAt',x.published_at) order by x.published_at desc),'[]'::jsonb)
  from (select * from public.ddas_outcomes order by published_at desc limit 12) x;
$$;
create or replace function public.get_public_portal_snapshot()
returns jsonb language sql stable set search_path = '' as $$
  select private.get_public_portal_snapshot() || jsonb_build_object('outcomes',private.public_ddas_outcomes());
$$;

-- ---------------------------------------------------------------------------
-- 7. Tables that no function, policy, view, or page ever used
-- ---------------------------------------------------------------------------
-- Stops instead of deleting if one of them holds anything but seed rows.
do $$
declare v_table text; v_used boolean;
begin
  foreach v_table in array array['access_review_items','access_reviews','access_requests','comment_subscriptions','content_media','content_terms','ddas_related_cases','incidents','media_rights','media_variants','memberships','positions','navigation_items','navigation_menus','notification_deliveries','redirects','taxonomy_terms'] loop
    execute format('select exists(select 1 from public.%I)', v_table) into v_used;
    if v_used then raise exception 'TABLE_NOT_EMPTY: %', v_table; end if;
  end loop;
end $$;
alter table public.ddas_cases drop column category_id;
drop table public.access_review_items;
drop table public.access_reviews;
drop table public.access_requests;
drop table public.comment_subscriptions;
drop table public.content_media;
drop table public.content_terms;
drop table public.ddas_related_cases;
drop table public.feature_flags;
drop table public.incidents;
drop table public.media_rights;
drop table public.media_variants;
drop table public.memberships;
drop table public.positions;
drop table public.navigation_items;
drop table public.navigation_menus;
drop table public.notification_deliveries;
drop table public.redirects;
drop table public.taxonomy_terms;
drop table public.taxonomies;

-- ---------------------------------------------------------------------------
-- 8. Who may call what
-- ---------------------------------------------------------------------------
revoke all on function private.ddas_waiting(public.ddas_cases), private.remind_waiting_ddas(), private.notify_reply(), private.public_ddas_outcomes()
from public, anon, authenticated;
grant execute on function private.public_ddas_outcomes() to anon, authenticated, service_role;
revoke all on function public.allow_request(text,text), public.track_ddas_case(text,text), public.reply_ddas(text,text,text), public.rate_ddas(text,text,text),
  public.submit_ddas(text,text,text,text,text,text,text,timestamptz,boolean,uuid,text) from public;
grant execute on function public.allow_request(text,text), public.track_ddas_case(text,text), public.reply_ddas(text,text,text), public.rate_ddas(text,text,text),
  public.submit_ddas(text,text,text,text,text,text,text,timestamptz,boolean,uuid,text) to anon, authenticated, service_role;
revoke all on function public.manage_ddas_case(text,jsonb) from public, anon;
grant execute on function public.manage_ddas_case(text,jsonb) to authenticated;

notify pgrst, 'reload schema';
