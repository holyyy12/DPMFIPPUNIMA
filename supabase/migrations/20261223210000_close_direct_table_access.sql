-- The public key lets anyone talk to the database directly, so the tables
-- themselves have to refuse what the site would refuse.

-- 1. This older policy ignored visibility and showed internal documents to everyone.
drop policy if exists "published content is public" on public.contents;

-- 2. Editors work through the portal functions, which check the unit, the
--    approval and write the audit trail. Direct edits went around all three.
drop policy if exists contents_editor_read on public.contents;
drop policy if exists contents_editor_write on public.contents;
drop policy if exists revisions_editor_read on public.content_revisions;
drop policy if exists workflow_editor_read on public.workflow_instances;
drop policy if exists program_progress_editor_read on public.program_progress;
drop policy if exists program_progress_editor_insert on public.program_progress;
drop policy if exists program_progress_editor_update on public.program_progress;
drop policy if exists program_progress_updates_editor_read on public.program_progress_updates;
drop policy if exists program_progress_updates_editor_insert on public.program_progress_updates;

revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke insert, update, delete, truncate, references, trigger on tables from anon, authenticated;

-- Tables without a rule for a role give that role nothing to read either.
do $$
declare v_table record; v_role text;
begin
  for v_table in
    select c.oid, c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p')
  loop
    foreach v_role in array array['anon','authenticated'] loop
      if not exists(
        select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = v_table.relname
          and p.cmd in ('SELECT','ALL') and p.roles && array[v_role,'public']::name[]
      ) then
        execute format('revoke select on public.%I from %I', v_table.relname, v_role);
      end if;
    end loop;
  end loop;
end $$;

-- 3. The two program functions relied on the direct edits closed above.
create or replace function public.update_program_progress(
  p_slug text, p_title text, p_summary text, p_unit_label text, p_media_kind text, p_image_url text,
  p_progress_percent smallint, p_success_percent smallint, p_public_note text
) returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_content public.contents%rowtype; v_actor uuid := auth.uid();
begin
  if v_actor is null or not private.has_active_admin_session() then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  select * into v_content from public.contents where slug = p_slug and deleted_at is null;
  if not found then raise exception 'PROGRAM_NOT_FOUND'; end if;
  if not private.allows('content.update.all')
    and not (v_content.unit_id is not null and private.allows('content.update.unit', v_content.unit_id)) then
    raise exception 'FORBIDDEN';
  end if;
  if p_media_kind not in ('photo','video','gallery') then raise exception 'INVALID_MEDIA_KIND'; end if;
  update public.contents set title = p_title, summary = p_summary, updated_at = now(),
    seo = coalesce(seo,'{}'::jsonb) || jsonb_build_object('program',
      jsonb_build_object('unit',p_unit_label,'media',p_media_kind,'image',p_image_url))
  where id = v_content.id;
  insert into public.program_progress(content_id,progress_percent,success_percent,public_note,updated_by)
  values(v_content.id,p_progress_percent,p_success_percent,p_public_note,v_actor)
  on conflict(content_id) do update set progress_percent = excluded.progress_percent,
    success_percent = excluded.success_percent, public_note = excluded.public_note,
    updated_by = excluded.updated_by, updated_at = now();
  insert into public.program_progress_updates(content_id,progress_percent,success_percent,public_note,created_by)
  values(v_content.id,p_progress_percent,p_success_percent,p_public_note,v_actor);
  return jsonb_build_object('slug',p_slug,'progress',p_progress_percent,'success',p_success_percent,'updatedAt',now());
end $$;
revoke all on function public.update_program_progress(text,text,text,text,text,text,smallint,smallint,text) from public, anon, authenticated;
alter function public.update_admin_program(text,text,text,text,text,text,smallint,smallint,text,jsonb,text,text) security definer;

-- 4. Anyone can call these functions, so the tables cap what one call can store.
alter table public.ddas_cases add constraint ddas_cases_size
  check (length(subject) <= 200 and length(body_ciphertext) <= 120000 and length(ticket_public_id) <= 64
    and length(created_idempotency_key) <= 200 and length(category) <= 100) not valid;
alter table public.ddas_private_contacts add constraint ddas_private_contacts_size
  check (length(address_ciphertext) <= 4000 and length(address_hash) <= 200) not valid;
alter table public.ddas_reporter_replies add constraint ddas_reporter_replies_size
  check (length(body_ciphertext) <= 40000) not valid;
alter table public.comment_reports add constraint comment_reports_size
  check (length(detail) <= 2000 and length(reporter_fingerprint_hash) <= 128) not valid;
alter table public.survey_responses add constraint survey_responses_size
  check (length(dedupe_hash) <= 128) not valid;

create or replace function public.report_public_comment(
  p_comment_id uuid, p_category text, p_detail text, p_fingerprint_hash text, p_request_id uuid
) returns uuid language plpgsql security definer set search_path to '' as $$
declare v_id uuid;
begin
  if p_category is null or p_category not in ('spam','harassment','privacy','misinformation','other') then raise exception 'REPORT_INVALID'; end if;
  if not exists(select 1 from public.comments where id = p_comment_id and status = 'published') then raise exception 'COMMENT_UNAVAILABLE'; end if;
  if exists(select 1 from public.comment_reports where comment_id = p_comment_id
    and reporter_fingerprint_hash = p_fingerprint_hash and created_at > now() - interval '24 hours') then return null; end if;
  -- Admins already see the comment; more reports add nothing but noise.
  if (select count(*) from public.comment_reports where comment_id = p_comment_id and status = 'open') >= 20 then return null; end if;
  insert into public.comment_reports(comment_id,category,detail,reporter_fingerprint_hash)
  values(p_comment_id,p_category,nullif(trim(p_detail),''),p_fingerprint_hash) returning id into v_id;
  perform public.append_audit_event('public','comments.report','comment',p_comment_id,
    jsonb_build_object('category',p_category),'success',null,p_request_id);
  return v_id;
end $$;

-- 5. Password attempts are also counted per network, so one sender cannot try many addresses.
create or replace function public.allow_request(p_kind text, p_hash text)
returns boolean language plpgsql security definer set search_path to '' as $$
declare
  v_max integer := case p_kind when 'ddas' then 10 when 'reply' then 20 when 'comment' then 20
    when 'report' then 20 when 'survey' then 40 when 'reset' then 5 when 'register' then 10
    when 'signup' then 60 when 'signup_all' then 300 when 'login' then 20 when 'login_net' then 60
    when 'track' then 60 when 'account' then 20 end;
  v_window interval := case when p_kind in ('reset','register','signup','signup_all') then interval '1 hour' else interval '10 minutes' end;
  v_hits integer;
begin
  if v_max is null or p_hash is null or length(p_hash) not between 32 and 64 then raise exception 'INVALID_LIMIT'; end if;
  delete from public.request_limits where bucket < now() - interval '1 day';
  insert into public.request_limits as l(key,bucket)
  values(p_kind||':'||p_hash, date_bin(v_window, now(), timestamptz '2026-01-01 00:00+00'))
  on conflict(key,bucket) do update set hits = l.hits + 1
  returning hits into v_hits;
  return v_hits <= v_max;
end $$;

-- 6. Public files open by their own address; listing the whole folder is for media editors.
drop policy if exists storage_public_media_read on storage.objects;
create policy storage_editor_media_read on storage.objects for select to authenticated
  using (bucket_id = 'public-media' and public.has_permission('media.create.all'));

notify pgrst, 'reload schema';
