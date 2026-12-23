-- Run as one transaction. Nothing survives.
begin;
insert into public.ormawa_units(name,code) values('Himpunan Uji Daftar','UJIDAFTAR');
set local role anon;
select public.register_admin(' Uji@Example.com ','Pengurus  Uji','kata-sandi-uji-1','ormawa','Himpunan Uji');
-- A second registration cannot replace the waiting one.
select public.register_admin('uji@example.com','Orang Lain','kata-sandi-lain-2','chairperson','');
do $$ begin
  begin perform public.register_admin('a@example.com','A','pendek','chairperson',''); raise exception 'short password accepted';
  exception when raise_exception then if sqlerrm <> 'INVALID_REGISTRATION' then raise; end if; end;
  begin perform public.register_admin('a@example.com','A','kata-sandi-uji-1','super_admin',''); raise exception 'super admin accepted';
  exception when raise_exception then if sqlerrm <> 'INVALID_REGISTRATION' then raise; end if; end;
  begin perform public.list_admin_registrations(); raise exception 'anon can list';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_registration_hash(gen_random_uuid()); raise exception 'anon can read hashes';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.admin_registrations; raise exception 'anon can read the table';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ declare r public.admin_registrations%rowtype; begin
  select * into strict r from public.admin_registrations where email='uji@example.com';
  if r.display_name <> 'Pengurus Uji' or r.requested_role <> 'ormawa' then raise exception 'first registration was replaced'; end if;
  if r.password_hash <> extensions.crypt('kata-sandi-uji-1',r.password_hash) then raise exception 'wrong hash'; end if;
  if exists(select 1 from auth.users where email='uji@example.com') then raise exception 'account exists before confirmation'; end if;
  if not exists(select 1 from public.notifications where dedupe_key='account.registration:'||r.id) then raise exception 'super admin not notified'; end if;
end $$;
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','aal','aal1','sub',
  (select x from unnest(private.role_holders('super_admin')) x limit 1))::text, true);
set local role authenticated;
do $$ declare v jsonb; v_id uuid; begin
  v := public.list_admin_registrations();
  if v::text like '%password%' or v::text like '%$2a$%' then raise exception 'hash exposed'; end if;
  v_id := (select (x->>'id')::uuid from jsonb_array_elements(v) x where x->>'email'='uji@example.com');
  v := public.confirm_admin_registration(v_id,'ormawa',null,null);
  if v->>'code' <> 'invalid_ormawa_unit' then raise exception 'missing unit accepted: %', v; end if;
  begin perform public.admin_registration_hash(v_id); raise exception 'admin can read hashes';
  exception when insufficient_privilege then null; end;
  v := public.reject_admin_registration(v_id);
  if v->>'email' <> 'uji@example.com' or jsonb_array_length(public.list_admin_registrations()) <> 0 then raise exception 'not rejected'; end if;
end $$;
reset role;
update public.user_roles set role_id=(select id from public.roles where key='chairperson') where profile_id=auth.uid();
set local role authenticated;
do $$ begin
  perform public.list_admin_registrations(); raise exception 'chairperson can list';
exception when raise_exception then if sqlerrm <> 'SUPER_ADMIN_REQUIRED' then raise; end if; end $$;
reset role;
select 'Admin registration rules verified' as result;
rollback;
