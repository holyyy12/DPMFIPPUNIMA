-- Transaction-only fixtures: no record remains afterward.
begin;
do $$ declare v record; v_id uuid; begin
  for v in select * from (values('chair','chairperson'),('hima','ormawa')) x(tag,role) loop
    v_id := gen_random_uuid();
    insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values(v_id,'rb-'||v_id||'@example.com',now(),'{}');
    update public.profiles set status='active',display_name='Rollback '||v.tag where id=v_id;
    insert into public.user_roles(profile_id,role_id,reason) select v_id,id,'Rollback fixture' from public.roles where key=v.role;
    perform set_config('t.'||v.tag,v_id::text,true);
  end loop;
  for v in select * from (values('first','published'),('second','published'),('draft','draft')) x(tag,status) loop
    insert into public.contents(title,slug,summary,body,status,content_type_id,published_at)
    select 'Rollback '||v.tag,'rollback-pin-'||v.tag,'','{"schemaVersion":1,"blocks":[]}',v.status::public.content_status,id,now()
    from public.content_types where key='berita' returning id into v_id;
    perform set_config('t.'||v.tag,v_id::text,true);
  end loop;
end $$;
create function pg_temp.act_as(p_tag text) returns void language sql as $$
  select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('t.'||p_tag),'role','authenticated','aal','aal1')::text,true);
$$;
create function pg_temp.pin(p_tag text, p_on boolean, p_error text default null) returns void language plpgsql as $$
begin
  begin perform public.pin_news(current_setting('t.'||p_tag)::uuid,p_on);
  exception when others then
    if sqlerrm is distinct from p_error then raise exception 'expected % but got %',p_error,sqlerrm; end if;
    return;
  end;
  if p_error is not null then raise exception 'expected % but this was allowed',p_error; end if;
end $$;
create function pg_temp.pinned() returns text language sql as $$
  select coalesce(string_agg(x->>'title',','),'') from jsonb_array_elements(public.get_public_portal_snapshot()->'contents') x where (x->>'featured')::boolean;
$$;
grant execute on all functions in schema pg_temp to authenticated;

set local role authenticated;
do $$ begin
  perform pg_temp.act_as('hima');
  perform pg_temp.pin('first',true,'FORBIDDEN');
  perform pg_temp.act_as('chair');
  perform pg_temp.pin('first',true);
  perform pg_temp.pin('second',true);
  if pg_temp.pinned() <> 'Rollback second' then raise exception 'ONE_PIN_EXPECTED: %',pg_temp.pinned(); end if;
  perform pg_temp.pin('draft',true,'NOT_PUBLISHED');
  perform pg_temp.pin('second',false);
  if pg_temp.pinned() <> '' then raise exception 'PIN_NOT_RELEASED'; end if;
end $$;
reset role;
rollback;
