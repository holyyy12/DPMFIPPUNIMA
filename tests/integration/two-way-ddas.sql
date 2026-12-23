-- Transaction-only fixtures: nothing is sent and no record remains afterward.
begin;
do $$ declare v record; v_id uuid; v_unit uuid; v_ormawa uuid; v_period uuid; begin
  insert into public.periods(name,slug,starts_at,ends_at) values('Rollback period','rollback-'||gen_random_uuid(),now(),now()+interval '1 year') returning id into v_period;
  insert into public.dpm_units(period_id,name,slug,code) values(v_period,'Rollback Komisi A','rollback-a','RB_A') returning id into v_unit;
  insert into public.ormawa_units(name,code) values('Rollback HIMA','RB_HIMA') returning id into v_ormawa;
  perform set_config('t.unit_a',v_unit::text,true), set_config('t.ormawa',v_ormawa::text,true);
  for v in select * from (values('chair','chairperson'),('sec','secretary'),('unit','organization_unit'),('hima','ormawa')) x(tag,role) loop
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
create function pg_temp.fails(p_sql text, p_error text) returns void language plpgsql as $$
begin
  begin execute p_sql;
  exception when others then
    if sqlerrm <> p_error then raise exception 'expected % but got % for %',p_error,sqlerrm,p_sql; end if;
    return;
  end;
  raise exception 'expected % but this was allowed: %',p_error,p_sql;
end $$;
create function pg_temp.told(p_tag text, p_type text) returns integer language sql security definer as $$
  select count(*)::int from public.notifications where recipient_id=current_setting('t.'||p_tag)::uuid and type=p_type;
$$;
create function pg_temp.act(p_action text, p_payload jsonb) returns void language sql as $$
  select public.manage_ddas_case(p_action,p_payload||jsonb_build_object('id',current_setting('t.case')));
$$;
create function pg_temp.seen() returns jsonb language sql as $$
  select x from jsonb_array_elements(public.get_admin_portal_snapshot()->'ddasCases') x where x->>'id'=current_setting('t.case');
$$;
create function pg_temp.track() returns jsonb language sql as $$
  select public.track_ddas_case('D-DAS-2026-TWOWAYTWOWAYTWOWAYTW',repeat('a',64));
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- The reporter sends a case with a category. The old ten-argument call keeps working.
select set_config('request.jwt.claims','{"role":"anon"}',true);
set local role anon;
do $$ begin
  perform public.submit_ddas('D-DAS-2026-TWOWAYTWOWAYTWOWAYTW',repeat('a',64),'Rollback subject',repeat('c',50),gen_random_uuid()::text,'contact',repeat('b',64),now(),true,gen_random_uuid(),'Fasilitas');
  perform public.submit_ddas('D-DAS-2026-OLDSITEOLDSITEOLDSITE',repeat('e',64),'Rollback subject',repeat('c',50),gen_random_uuid()::text,null,null,now(),false,gen_random_uuid());
  if public.track_ddas_case('D-DAS-2026-TWOWAYTWOWAYTWOWAYTW',repeat('b',64)) is not null then raise exception 'WRONG_SECRET_TRACKS'; end if;
  if not (pg_temp.track()->>'canReply')::boolean or (pg_temp.track()->>'canRate')::boolean then raise exception 'NEW_CASE_ABILITIES'; end if;
  perform pg_temp.fails($q$select public.reply_ddas('D-DAS-2026-TWOWAYTWOWAYTWOWAYTW',repeat('b',64),repeat('r',40))$q$,'NOT_VERIFIED');
  perform pg_temp.fails($q$select public.rate_ddas('D-DAS-2026-TWOWAYTWOWAYTWOWAYTW',repeat('a',64),'helped')$q$,'NOT_FINISHED');
  begin perform 1 from public.ddas_reporter_replies; raise exception 'REPLIES_ARE_PUBLIC'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.ddas_outcomes; raise exception 'OUTCOME_TABLE_IS_PUBLIC'; exception when insufficient_privilege then null; end;
  begin perform public.manage_ddas_case('ddas.priority','{}'); raise exception 'MANAGE_IS_PUBLIC'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('t.case',(select id::text from public.ddas_cases where ticket_public_id='D-DAS-2026-TWOWAYTWOWAYTWOWAYTW'),true);

-- An unanswered case is late after the promised days, and one reminder a day is enough.
update public.ddas_cases set submitted_at=now()-interval '3 days' where id=current_setting('t.case')::uuid;
do $$ begin
  perform private.remind_waiting_ddas(), private.remind_waiting_ddas();
  if pg_temp.told('chair','ddas.waiting')<>1 or pg_temp.told('unit','ddas.waiting')<>0 then raise exception 'REMINDER_RECIPIENTS'; end if;
end $$;

set local role authenticated;
do $$ declare c uuid := current_setting('t.case')::uuid; x jsonb; begin
  perform pg_temp.act_as('chair');
  x := pg_temp.seen();
  if x->>'waiting'<>'first' or x->>'category'<>'Fasilitas' or x->>'first_response_at' is not null or (x->>'new_reply')::boolean then raise exception 'LATE_CASE %',x; end if;
  perform pg_temp.act('ddas.priority','{"priority":"high"}');
  perform pg_temp.fails($q$select pg_temp.act('ddas.priority','{"priority":"soon"}')$q$,'INVALID_PRIORITY');
  perform pg_temp.fails($q$select pg_temp.act('ddas.outcome_save','{"title":"Judul hasil","summary":"Ringkasan hasil yang cukup panjang."}')$q$,'NOT_FINISHED');
  perform public.admin_portal_action('ddas.status',jsonb_build_object('id',c,'status','triaged'));
  perform public.admin_portal_action('ddas.assign',jsonb_build_object('id',c,'unitId',current_setting('t.unit_a'),'ormawaUnitId',current_setting('t.ormawa')));
  perform public.admin_portal_action('ddas.status',jsonb_build_object('id',c,'status','waiting_for_information'));
  x := pg_temp.seen();
  if x->>'waiting' is not null or x->>'first_response_at' is null or x->>'priority'<>'high' then raise exception 'ANSWERED_CASE %',x; end if;
  perform pg_temp.act_as('hima');
  perform pg_temp.fails($q$select pg_temp.act('ddas.priority','{"priority":"low"}')$q$,'DPM_ONLY');
  perform pg_temp.act_as('sec');
  perform pg_temp.fails($q$select pg_temp.act('ddas.priority','{"priority":"low"}')$q$,'FORBIDDEN');
end $$;
reset role;

-- A reply moves the case on, tells the handlers once, and does not mail the reporter.
select set_config('t.mails',(select count(*)::text from public.jobs where type='email'),true);
update public.ddas_public_timeline set occurred_at=occurred_at-interval '1 minute' where case_id=current_setting('t.case')::uuid;
select set_config('request.jwt.claims','{"role":"anon"}',true);
set local role anon;
do $$ begin
  perform public.reply_ddas('D-DAS-2026-TWOWAYTWOWAYTWOWAYTW',repeat('a',64),repeat('r',40));
  if pg_temp.track()->>'status'<>'in_progress' or jsonb_array_length(pg_temp.track()->'replies')<>1 then raise exception 'REPLY_NOT_SHOWN'; end if;
  for i in 2..10 loop perform public.reply_ddas('D-DAS-2026-TWOWAYTWOWAYTWOWAYTW',repeat('a',64),repeat('r',40)); end loop;
  perform pg_temp.fails($q$select public.reply_ddas('D-DAS-2026-TWOWAYTWOWAYTWOWAYTW',repeat('a',64),repeat('r',40))$q$,'REPLY_LIMIT');
end $$;
reset role;
do $$ begin
  if pg_temp.told('chair','ddas.reply')<>10 or pg_temp.told('unit','ddas.reply')<>10 or pg_temp.told('hima','ddas.reply')<>10 or pg_temp.told('sec','ddas.reply')<>0 then raise exception 'REPLY_RECIPIENTS'; end if;
  if (select count(*) from public.jobs where type='email')<>current_setting('t.mails')::int then raise exception 'REPORTER_MAILED_ABOUT_OWN_REPLY'; end if;
end $$;
set local role authenticated;
do $$ declare c uuid := current_setting('t.case')::uuid; begin
  perform pg_temp.act_as('hima');
  if jsonb_array_length(public.admin_ddas_evidence(c)->'replies')<>10 or not (pg_temp.seen()->>'new_reply')::boolean then raise exception 'HANDLER_REPLIES'; end if;
  perform pg_temp.act_as('unit');
  perform public.admin_portal_action('ddas.status',jsonb_build_object('id',c,'status','resolved'));
  perform pg_temp.fails($q$select pg_temp.act('ddas.outcome_save','{"title":"Judul hasil","summary":"Ringkasan hasil yang cukup panjang."}')$q$,'DPM_ONLY');
  perform pg_temp.act_as('chair');
  perform public.admin_portal_action('ddas.status',jsonb_build_object('id',c,'status','closed'));
  perform pg_temp.fails($q$select pg_temp.act('ddas.outcome_save','{"title":"Judul hasil","summary":"Hubungi pelapor di 0812 3456 7890 untuk detailnya."}')$q$,'OUTCOME_IDENTITY');
  perform pg_temp.fails($q$select pg_temp.act('ddas.outcome_save','{"title":"Judul hasil","summary":"Terkait tiket D-DAS-2026-TWOWAY sudah selesai."}')$q$,'OUTCOME_IDENTITY');
  perform pg_temp.act('ddas.outcome_save','{"title":"Jam ruang belajar","summary":"Periode 2026-2027: ruang belajar buka sampai pukul 21.00 sejak 12-12-2026."}');
  if pg_temp.seen()->>'finished_at' is null or pg_temp.seen()->'outcome'->>'title'<>'Jam ruang belajar' then raise exception 'FINISHED_CASE'; end if;
end $$;
reset role;

-- The public sees the outcome without the case, and the reporter can rate but no longer reply.
select set_config('request.jwt.claims','{"role":"anon"}',true);
set local role anon;
do $$ declare v jsonb := public.get_public_portal_snapshot(); begin
  if v->'outcomes'->0->>'title'<>'Jam ruang belajar' or v->'outcomes'->0->>'category'<>'Fasilitas' then raise exception 'OUTCOME_NOT_PUBLIC'; end if;
  if (v->'outcomes')::text like '%'||current_setting('t.case')||'%' or v::text like '%TWOWAY%' then raise exception 'OUTCOME_LEAKS_CASE'; end if;
  perform pg_temp.fails($q$select public.reply_ddas('D-DAS-2026-TWOWAYTWOWAYTWOWAYTW',repeat('a',64),repeat('r',40))$q$,'CASE_CLOSED');
  perform pg_temp.fails($q$select public.rate_ddas('D-DAS-2026-TWOWAYTWOWAYTWOWAYTW',repeat('a',64),'great')$q$,'INVALID_RATING');
  perform public.rate_ddas('D-DAS-2026-TWOWAYTWOWAYTWOWAYTW',repeat('a',64),'not_yet');
  if pg_temp.track()->>'rating'<>'not_yet' then raise exception 'RATING_LOST'; end if;
  for i in 1..10 loop if not public.allow_request('ddas',repeat('k',43)) then raise exception 'LIMIT_TOO_EARLY'; end if; end loop;
  if public.allow_request('ddas',repeat('k',43)) then raise exception 'LIMIT_MISSING'; end if;
  if not public.allow_request('ddas',repeat('m',43)) or not public.allow_request('comment',repeat('k',43)) then raise exception 'LIMIT_SHARED'; end if;
end $$;
reset role;
do $$ begin if pg_temp.told('chair','ddas.rating')<>1 then raise exception 'RATING_NOT_TOLD'; end if; end $$;
set local role authenticated;
do $$ begin
  perform pg_temp.act_as('chair');
  perform pg_temp.act('ddas.outcome_remove','{}');
  if jsonb_array_length(public.get_public_portal_snapshot()->'outcomes')<>0 then raise exception 'OUTCOME_STAYS'; end if;
end $$;
reset role;
rollback;
