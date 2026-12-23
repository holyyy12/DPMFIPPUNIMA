-- Run as one transaction. Nothing survives.
begin;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
  ('aaaaaaaa-0000-4000-8000-000000000001','ana.rahasia@example.com',now(),'{"display_name":"Ana Contoh"}'),
  ('aaaaaaaa-0000-4000-8000-000000000002','budi.rahasia@example.com',now(),'{}');
insert into public.comment_threads(resource_type,resource_key,mode,status,max_depth) values('publication','publication:uji-akun','pre','active',3);
do $$ begin
  if (select display_name from public.profiles where id='aaaaaaaa-0000-4000-8000-000000000002') <> 'Pengguna' then raise exception 'email became a name'; end if;
end $$;

-- Visitors read, but cannot write or learn who wrote something.
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $$ begin
  begin perform public.create_comment('publication:uji-akun','Tanpa akun',false); raise exception 'visitor commented';
  exception when insufficient_privilege then null; end;
  begin perform author_profile_id from public.comments; raise exception 'visitor sees authors';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

select set_config('request.jwt.claims','{"role":"authenticated","aal":"aal1","sub":"aaaaaaaa-0000-4000-8000-000000000001"}',true);
set local role authenticated;
do $$ declare a uuid; n uuid; v jsonb; t text; begin
  a := public.create_comment('publication:uji-akun','Komentar tanpa nama',true);
  n := public.create_comment('publication:uji-akun','Komentar dengan nama',false);
  perform set_config('test.anon',a::text,true), set_config('test.named',n::text,true);
  v := public.list_comments('publication:uji-akun');
  if (select count(*) from jsonb_array_elements(v) x where (x->>'mine')::boolean) <> 2 then raise exception 'own comments not marked: %', v; end if;
  if (select x->>'display_name' from jsonb_array_elements(v) x where x->>'id'=a::text) is not null then raise exception 'anonymous name shown'; end if;
  perform public.save_my_account('Ana Baru','aaaaaaaa-0000-4000-8000-000000000001/bbbbbbbb-0000-4000-8000-000000000001.webp');
  v := public.list_comments('publication:uji-akun');
  if (select x->>'display_name' from jsonb_array_elements(v) x where x->>'id'=n::text) <> 'Ana Baru' then raise exception 'name not updated'; end if;
  if (select x->>'avatar' from jsonb_array_elements(v) x where x->>'id'=a::text) is not null then raise exception 'anonymous picture shown'; end if;
  begin perform public.save_my_account('Ana','aaaaaaaa-0000-4000-8000-000000000002/bbbbbbbb-0000-4000-8000-000000000001.webp'); raise exception 'foreign picture';
  exception when raise_exception then if sqlerrm <> 'INVALID_AVATAR' then raise; end if; end;
  -- A member is not an admin, whatever they call.
  begin update public.profiles set status='active' where id=auth.uid(); raise exception 'member edits own status';
  exception when insufficient_privilege then null; end;
  if public.is_active_admin_session() then raise exception 'member admitted as admin'; end if;
  foreach t in array array['public.get_admin_portal_snapshot()','public.list_admin_registrations()',
    'public.reject_admin_registration(gen_random_uuid())','public.confirm_admin_registration(gen_random_uuid(),''super_admin'')',
    'public.moderate_comment(gen_random_uuid(),''deleted'',''other'',null,gen_random_uuid())',
    'public.admin_portal_action(''content.save'',''{}'')','public.admin_portal_action(''permission.set'',''{}'')',
    'public.manage_admin_directory(''period.create'',''{}'')','public.manage_ormawa_unit(''ormawa.unit.save'',''{}'')',
    'public.manage_ddar(''ddar.save'',''{}'')','public.manage_ddas_case(''ddas.priority'',''{}'')','public.create_admin_unit(''a'',''a'',''a'',''a'',''commission'')',
    'public.prepare_admin_account(''x@example.com'',''X'',''super_admin'',null,null)','public.prepare_admin_email_invite(''x@example.com'',''X'',''super_admin'',null)',
    'public.create_admin_program(''a'',''a'',''a'',1,1,''a'',''a'',''a'',''[]'')','public.register_admin_media(''public-media'',''a'',''a'',''image/png'',1,''a'',''a'',''a'',null)'] loop
    begin execute 'select '||t; raise exception 'ALLOWED';
    exception when others then if sqlerrm = 'ALLOWED' then raise exception 'member may call %', t; end if; end;
  end loop;
  if exists(select 1 from public.get_moderation_queue()) then raise exception 'member reads the moderation queue'; end if;
  begin perform public.admin_ddas_evidence(gen_random_uuid()); raise exception 'member reads evidence';
  exception when raise_exception then if sqlerrm <> 'FORBIDDEN' then raise; end if; end;
end $$;
do $$ declare t text; c bigint; begin
  foreach t in array array['audit_events','approval_requests','ddas_cases','ddas_private_contacts','ddas_internal_notes','ddas_attachments','ddas_public_timeline',
    'user_roles','settings','moderation_events','comment_reports','jobs','outbox_events','survey_responses','scoped_grants','ormawa_units'] loop
    begin execute format('select count(*) from public.%I',t) into c; if c > 0 then raise exception 'ROWS'; end if;
    exception when insufficient_privilege then null; when raise_exception then raise exception 'member reads %', t; end;
  end loop;
  if (select count(*) from public.profiles) <> 1 then raise exception 'member reads other profiles'; end if;
end $$;
reset role;

-- Someone else cannot delete it; the author can, and a reply keeps its place.
select set_config('request.jwt.claims','{"role":"authenticated","aal":"aal1","sub":"aaaaaaaa-0000-4000-8000-000000000002"}',true);
set local role authenticated;
do $$ begin
  if public.delete_own_comment(current_setting('test.anon')::uuid) then raise exception 'foreign comment deleted'; end if;
  perform public.create_comment('publication:uji-akun','Balasan Budi',false,current_setting('test.anon')::uuid);
  if exists(select 1 from jsonb_array_elements(public.list_comments('publication:uji-akun')) x where (x->>'mine')::boolean and x->>'id'=current_setting('test.anon')) then raise exception 'wrong owner'; end if;
end $$;
reset role;
select set_config('request.jwt.claims','{"role":"authenticated","aal":"aal1","sub":"aaaaaaaa-0000-4000-8000-000000000001"}',true);
set local role authenticated;
do $$ declare v jsonb; begin
  if not public.delete_own_comment(current_setting('test.anon')::uuid) or not public.delete_own_comment(current_setting('test.named')::uuid) then raise exception 'own comment stays'; end if;
  if public.delete_own_comment(current_setting('test.named')::uuid) then raise exception 'deleted twice'; end if;
  v := public.list_comments('publication:uji-akun');
  if jsonb_array_length(v) <> 2 or v::text like '%tanpa nama%' or v::text like '%Ana Baru%' then raise exception 'wrong list after deletion: %', v; end if;
end $$;
reset role;
do $$ begin
  if exists(select 1 from public.audit_events where actor_profile_id::text like 'aaaaaaaa-%') then raise exception 'audit names a commenter'; end if;
end $$;

-- A suspended member cannot comment.
update public.profiles set status='suspended' where id='aaaaaaaa-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin perform public.create_comment('publication:uji-akun','Masih bisa?',true); raise exception 'suspended member commented';
exception when raise_exception then if sqlerrm <> 'LOGIN_REQUIRED' then raise; end if; end $$;
reset role;

-- A member asks for a role and gets exactly the one the Super Admin picks.
select set_config('request.jwt.claims','{"role":"authenticated","aal":"aal1","sub":"aaaaaaaa-0000-4000-8000-000000000002"}',true);
set local role authenticated;
select set_config('test.code',public.request_admin_role('secretary'),true);
reset role;
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','aal','aal1','sub',
  (select x from unnest(private.role_holders('super_admin')) x limit 1))::text, true);
set local role authenticated;
do $$ declare v jsonb; r jsonb; begin
  v := public.list_admin_registrations()->0;
  if v->>'code' <> current_setting('test.code') or not (v->>'member')::boolean then raise exception 'code differs: %', v; end if;
  if public.get_admin_portal_snapshot()->>'users' like '%budi.rahasia%' then raise exception 'members listed as admins'; end if;
  r := public.confirm_admin_registration((v->>'id')::uuid,'organization_unit',null,null);
  if r->>'code' <> 'invalid_unit' then raise exception 'unit not required: %', r; end if;
  r := public.confirm_admin_registration((v->>'id')::uuid,'secretary',null,null);
  if not (r->>'done')::boolean then raise exception 'not confirmed: %', r; end if;
  if public.get_admin_portal_snapshot()->>'users' not like '%budi.rahasia%' then raise exception 'new admin missing'; end if;
end $$;
reset role;

-- Google proves the owner, so an older password and its sessions stop working.
update auth.users set encrypted_password='x' where id='aaaaaaaa-0000-4000-8000-000000000001';
insert into auth.sessions(id,user_id) values(gen_random_uuid(),'aaaaaaaa-0000-4000-8000-000000000001');
insert into auth.identities(id,user_id,provider,provider_id,identity_data) values(gen_random_uuid(),'aaaaaaaa-0000-4000-8000-000000000001','google','uji-google','{}');
do $$ begin
  if exists(select 1 from auth.users where id='aaaaaaaa-0000-4000-8000-000000000001' and encrypted_password is not null)
    or exists(select 1 from auth.sessions where user_id='aaaaaaaa-0000-4000-8000-000000000001') then raise exception 'old password survives Google'; end if;
end $$;
select 'Member account rules verified' as result;
rollback;
