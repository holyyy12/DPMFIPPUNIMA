-- Transaction-only fixtures: nothing is sent and no record remains afterward.
begin;
do $$ declare v record; v_id uuid; v_unit uuid; v_unit_b uuid; v_ormawa uuid; v_period uuid; begin
  insert into public.periods(name,slug,starts_at,ends_at) values('Rollback period','rollback-'||gen_random_uuid(),now(),now()+interval '1 year') returning id into v_period;
  insert into public.dpm_units(period_id,name,slug,code) values(v_period,'Rollback Komisi A','rollback-a','RB_A') returning id into v_unit;
  insert into public.dpm_units(period_id,name,slug,code) values(v_period,'Rollback Komisi B','rollback-b','RB_B') returning id into v_unit_b;
  insert into public.ormawa_units(name,code) values('Rollback HIMA','RB_HIMA') returning id into v_ormawa;
  insert into public.organizations(name,slug,type,status,ormawa_unit_id) values('Rollback HIMA','rollback-hima','ormawa','active',v_ormawa);
  perform set_config('t.unit_a',v_unit::text,true), set_config('t.unit_b',v_unit_b::text,true), set_config('t.ormawa',v_ormawa::text,true);
  for v in select * from (values('super','super_admin'),('chair','chairperson'),('sec','secretary'),('unit','organization_unit'),('hima','ormawa')) x(tag,role) loop
    v_id := gen_random_uuid();
    insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values(v_id,'rb-'||v_id||'@example.com',now(),'{}');
    update public.profiles set status='active',display_name='Rollback '||v.tag where id=v_id;
    insert into public.user_roles(profile_id,role_id,unit_id,ormawa_unit_id,reason)
    select v_id,r.id,case when v.tag='unit' then v_unit end,case when v.tag='hima' then v_ormawa end,'Rollback fixture' from public.roles r where r.key=v.role;
    perform set_config('t.'||v.tag,v_id::text,true);
  end loop;
end $$;

create function pg_temp.act_as(p_tag text) returns void language sql as $$
  select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('t.'||p_tag),'role','authenticated','aal','aal1')::text,true);
$$;
create function pg_temp.fails(p_action text, p_payload jsonb, p_error text) returns void language plpgsql as $$
begin
  begin perform public.admin_portal_action(p_action,p_payload);
  exception when others then
    if sqlerrm <> p_error then raise exception 'expected % but got % for %',p_error,sqlerrm,p_action; end if;
    return;
  end;
  raise exception 'expected % but % was allowed',p_error,p_action;
end $$;
create function pg_temp.told(p_tag text, p_type text) returns integer language sql security definer as $$
  select count(*)::int from public.notifications where recipient_id=current_setting('t.'||p_tag)::uuid and type=p_type;
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- A reporter sends an aspiration, asks for email, and registers a device.
select set_config('request.jwt.claims','{"role":"anon"}',true);
set local role anon;
do $$ begin
  perform public.submit_ddas('D-DAS-2026-ROLLBACKROLLBACKROLL',repeat('a',64),'Rollback subject',repeat('c',50),gen_random_uuid()::text,'contact',repeat('b',64),now(),true,gen_random_uuid());
  perform public.save_push_subscription('https://fcm.googleapis.com/fcm/send/rollback-reporter',repeat('A',87),repeat('B',22),'D-DAS-2026-ROLLBACKROLLBACKROLL',repeat('a',64));
  begin
    perform public.save_push_subscription('https://fcm.googleapis.com/x',repeat('A',87),repeat('B',22),'D-DAS-2026-ROLLBACKROLLBACKROLL',repeat('c',64));
    raise exception 'WRONG_SECRET_ACCEPTED';
  exception when others then if sqlerrm<>'INVALID_RECEIPT' then raise; end if; end;
  begin
    perform public.save_push_subscription('https://127.0.0.1/x',repeat('A',87),repeat('B',22),'D-DAS-2026-ROLLBACKROLLBACKROLL',repeat('a',64));
    raise exception 'FOREIGN_ENDPOINT_ACCEPTED';
  exception when others then if sqlerrm<>'INVALID_SUBSCRIPTION' then raise; end if; end;
  begin
    perform public.claim_deliveries(array['email'],1);
    raise exception 'QUEUE_IS_PUBLIC';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('t.case',(select id::text from public.ddas_cases where ticket_public_id='D-DAS-2026-ROLLBACKROLLBACKROLL'),true);
do $$ begin
  if pg_temp.told('super','ddas.new')<>1 or pg_temp.told('chair','ddas.new')<>1 or pg_temp.told('unit','ddas.new')<>0 or pg_temp.told('hima','ddas.new')<>0
    then raise exception 'NEW_CASE_RECIPIENTS'; end if;
  if (select count(*) from public.jobs where type='email' and payload->>'ticket'='D-DAS-2026-ROLLBACKROLLBACKROLL')<>1 then raise exception 'RECEIPT_EMAIL'; end if;
end $$;

-- Before it is assigned, neither a unit nor an ORMAWA sees the case.
set local role authenticated;
do $$ declare s jsonb; c uuid := current_setting('t.case')::uuid; a jsonb; begin
  perform pg_temp.act_as('unit');
  s := public.get_admin_portal_snapshot();
  if jsonb_array_length(s->'ddasCases')<>0 or jsonb_array_length(s->'users')<>0 or jsonb_array_length(s->'audit')<>0 then raise exception 'UNIT_SEES_TOO_MUCH'; end if;
  if not (s->'me'->'can'->>'content')::boolean or (s->'me'->'can'->>'publish')::boolean or (s->'me'->'can'->>'iam')::boolean then raise exception 'UNIT_MENU'; end if;
  perform pg_temp.fails('ddas.status',jsonb_build_object('id',c,'status','triaged'),'FORBIDDEN');
  perform pg_temp.act_as('hima');
  s := public.get_admin_portal_snapshot();
  if jsonb_array_length(s->'ddasCases')<>0 or jsonb_array_length(s->'users')<>0 or jsonb_array_length(s->'organizations')<>1 then raise exception 'ORMAWA_SEES_TOO_MUCH'; end if;
  perform pg_temp.act_as('sec');
  s := public.get_admin_portal_snapshot();
  if jsonb_array_length(s->'ddasCases')<>0 or jsonb_array_length(s->'users')<>0 then raise exception 'SECRETARY_SEES_TOO_MUCH'; end if;

  -- The chairperson follows the steps; shortcuts are refused.
  perform pg_temp.act_as('chair');
  perform pg_temp.fails('ddas.status',jsonb_build_object('id',c,'status','resolved'),'INVALID_TRANSITION');
  perform public.admin_portal_action('ddas.status',jsonb_build_object('id',c,'status','triaged'));
  perform public.admin_portal_action('ddas.assign',jsonb_build_object('id',c,'unitId',current_setting('t.unit_a')));
  perform pg_temp.fails('ddas.assign',jsonb_build_object('id',c,'unitId',current_setting('t.unit_a')),'NOTHING_CHANGED');
  perform public.admin_portal_action('ddas.internal_note',jsonb_build_object('id',c,'message','dpm note'));

  -- The unit now works on it and forwards it to the ORMAWA without losing progress.
  perform pg_temp.act_as('unit');
  if jsonb_array_length(public.get_admin_portal_snapshot()->'ddasCases')<>1 then raise exception 'UNIT_CASE_MISSING'; end if;
  perform public.admin_portal_action('ddas.status',jsonb_build_object('id',c,'status','in_progress'));
  perform pg_temp.fails('ddas.assign',jsonb_build_object('id',c,'unitId',current_setting('t.unit_b')),'DPM_ONLY');
  perform public.admin_portal_action('ddas.assign',jsonb_build_object('id',c,'ormawaUnitId',current_setting('t.ormawa')));
  s := public.get_admin_portal_snapshot()->'ddasCases'->0;
  if s->>'status'<>'in_progress' or s->>'assigned_unit' is null or s->>'assigned_ormawa'<>'Rollback HIMA' then raise exception 'FORWARDING %',s; end if;
  if s->'timeline'->-1->>'message' not like '%Rollback Komisi A dan Rollback HIMA%' then raise exception 'FORWARDING_NOT_TOLD'; end if;

  perform pg_temp.act_as('hima');
  if jsonb_array_length(public.get_admin_portal_snapshot()->'ddasCases')<>1 then raise exception 'ORMAWA_CASE_MISSING'; end if;
  perform public.admin_portal_action('ddas.internal_note',jsonb_build_object('id',c,'message','ormawa note'));
  s := public.admin_ddas_evidence(c);
  if jsonb_array_length(s->'notes')<>1 or s->'notes'->0->>'body'<>'ormawa note' or s->>'contactCiphertext' is not null then raise exception 'ORMAWA_EVIDENCE %',s; end if;
  perform public.admin_portal_action('ddas.status',jsonb_build_object('id',c,'status','resolved'));
  perform pg_temp.fails('ddas.status',jsonb_build_object('id',c,'status','closed'),'DPM_ONLY');
  perform pg_temp.act_as('unit');
  s := public.admin_ddas_evidence(c);
  if jsonb_array_length(s->'notes')<>2 or s->>'contactCiphertext'<>'contact' then raise exception 'UNIT_EVIDENCE'; end if;

  -- An ORMAWA edits its own page only, whatever id the request carries.
  perform pg_temp.act_as('hima');
  perform public.manage_admin_directory('organization.save',jsonb_build_object('id',gen_random_uuid(),'name','Rollback HIMA baru','slug','stolen-slug','shortName','RB','description','x','contact','{}'::jsonb));
  s := public.get_admin_portal_snapshot()->'organizations';
  if jsonb_array_length(s)<>1 or s->0->>'slug'<>'rollback-hima' or s->0->>'name'<>'Rollback HIMA baru' then raise exception 'ORMAWA_PAGE %',s; end if;
  begin
    perform public.manage_admin_directory('organization.save','{"name":"Rollback","slug":"x","contact":{"media":[{"url":"javascript:alert(1)"}]}}');
    raise exception 'UNSAFE_LINK_ACCEPTED';
  exception when others then if sqlerrm<>'INVALID_LINK' then raise; end if; end;
  begin
    perform public.manage_admin_directory('period.create','{"name":"Rollback"}');
    raise exception 'ORMAWA_CREATED_PERIOD';
  exception when others then if sqlerrm<>'SUPER_ADMIN_REQUIRED' then raise; end if; end;
  perform pg_temp.fails('content.save','{"title":"x","slug":"x"}','FORBIDDEN');

  -- Unit text: draft, review, corrections, review, published.
  perform pg_temp.act_as('unit');
  perform pg_temp.fails('content.save',jsonb_build_object('title','Rollback text','slug','rollback-text','unitId',current_setting('t.unit_a'),'status','published'),'APPROVAL_REQUIRED');
  perform pg_temp.fails('content.save',jsonb_build_object('title','Rollback text','slug','rollback-text','unitId',current_setting('t.unit_b')),'FORBIDDEN');
  a := public.admin_portal_action('content.save',jsonb_build_object('title','Rollback text','slug','rollback-text','unitId',current_setting('t.unit_a')));
  perform public.admin_portal_action('approval.submit',jsonb_build_object('id',a->>'id'));
  perform pg_temp.fails('content.save',jsonb_build_object('id',a->>'id','title','Changed','slug','rollback-text','unitId',current_setting('t.unit_a')),'IN_REVIEW');
  perform pg_temp.act_as('sec');
  s := (select x from jsonb_array_elements(public.get_admin_portal_snapshot()->'approvals') x where x->>'content_id'=a->>'id');
  if not (s->>'can_decide')::boolean then raise exception 'SECRETARY_CANNOT_DECIDE'; end if;
  perform pg_temp.fails('approval.decide',jsonb_build_object('id',s->>'id','decision','changes_requested'),'MESSAGE_REQUIRED');
  perform public.admin_portal_action('approval.decide',jsonb_build_object('id',s->>'id','decision','changes_requested','message','Perbaiki judul'));
  perform pg_temp.act_as('unit');
  perform public.admin_portal_action('content.save',jsonb_build_object('id',a->>'id','title','Rollback text 2','slug','rollback-text','unitId',current_setting('t.unit_a')));
  perform public.admin_portal_action('approval.submit',jsonb_build_object('id',a->>'id'));
  perform pg_temp.act_as('sec');
  s := (select x from jsonb_array_elements(public.get_admin_portal_snapshot()->'approvals') x where x->>'content_id'=a->>'id' and x->>'status'='pending');
  perform public.admin_portal_action('approval.decide',jsonb_build_object('id',s->>'id','decision','approved'));
  s := (select x from jsonb_array_elements(public.get_admin_portal_snapshot()->'contents') x where x->>'id'=a->>'id');
  if s->>'status'<>'published' or s->>'published_at' is null then raise exception 'APPROVED_NOT_PUBLISHED %',s; end if;

  -- Surveys close and open again.
  perform pg_temp.act_as('chair');
  a := public.admin_portal_action('survey.save','{"title":"Rollback survey","slug":"rollback-survey","options":["Ya","Tidak"]}');
  perform public.submit_public_survey((a->>'id')::uuid,'Ya',repeat('d',64));
  perform public.admin_portal_action('survey.close',jsonb_build_object('id',a->>'id'));
  if exists(select 1 from jsonb_array_elements(to_jsonb(public.public_surveys())) x where x->>'id'=a->>'id') then raise exception 'CLOSED_SURVEY_PUBLIC'; end if;
  s := (select x from jsonb_array_elements(public.get_admin_portal_snapshot()->'surveys') x where x->>'id'=a->>'id');
  if (s->>'is_open')::boolean or s->'results'->0->>'count'<>'1' then raise exception 'SURVEY_RESULT %',s; end if;
  perform public.admin_portal_action('survey.reopen',jsonb_build_object('id',a->>'id'));
  perform public.admin_portal_action('survey.save','{"title":"Rollback survey","slug":"rollback-survey-2","options":["Ya","Tidak"]}');
end $$;
reset role;

do $$ begin
  if pg_temp.told('unit','ddas.assigned')<>1 or pg_temp.told('hima','ddas.assigned')<>1 or pg_temp.told('unit','ddas.note')<>2 then
    raise exception 'ASSIGNMENT_NOTICES % % %',pg_temp.told('unit','ddas.assigned'),pg_temp.told('hima','ddas.assigned'),pg_temp.told('unit','ddas.note'); end if;
  if pg_temp.told('hima','ddas.note')<>0 then raise exception 'DPM_NOTE_LEAKED'; end if;
  if pg_temp.told('sec','approval.pending')<>2 or pg_temp.told('unit','approval.decided')<>2 then raise exception 'APPROVAL_NOTICES'; end if;
end $$;

-- The delivery worker claims, retries, and forgets dead devices.
set local role service_role;
do $$ declare v record; n integer := 0; begin
  for v in select * from public.claim_deliveries(array['push','email'],100) loop
    n := n+1;
    if v.type='push' and v.endpoint is null or v.type='email' and v.contact_ciphertext is null then raise exception 'DELIVERY_WITHOUT_TARGET'; end if;
    perform public.finish_delivery(v.id,case when v.type='push' then 'gone' else 'retry' end,'test');
  end loop;
  if n < 6 then raise exception 'TOO_FEW_DELIVERIES %',n; end if;
  if exists(select 1 from public.claim_deliveries(array['push','email'],100)) then raise exception 'CLAIMED_TWICE'; end if;
end $$;
reset role;
do $$ begin
  if exists(select 1 from public.push_subscriptions where endpoint like '%rollback-reporter') then raise exception 'DEAD_DEVICE_KEPT'; end if;
end $$;
rollback;
