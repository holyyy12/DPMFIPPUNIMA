-- Run as one transaction. Nothing survives. Admin removal of member comments.
begin;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values('aaaaaaaa-0000-4000-8000-000000000003','uji@example.com',now(),'{"display_name":"Mahasiswa Uji"}');
insert into public.comment_threads(resource_type,resource_key,mode,status,max_depth) values('publication','publication:transaction-comment-test','pre','active',3);
select set_config('request.jwt.claims','{"role":"authenticated","aal":"aal1","sub":"aaaaaaaa-0000-4000-8000-000000000003"}',true);
set local role authenticated;
do $$ declare v uuid; begin
  v := public.create_comment('publication:transaction-comment-test','Komentar uji',true);
  perform set_config('test.comment_id',v::text,true);
  perform set_config('test.reply_id',public.create_comment('publication:transaction-comment-test','Balasan uji',false,v)::text,true);
  begin perform public.moderate_comment(v,'deleted','other','test',gen_random_uuid()); raise exception 'member moderated';
  exception when raise_exception then if sqlerrm <> 'FORBIDDEN' then raise; end if; end;
end $$;
reset role;
select set_config('request.jwt.claims', jsonb_build_object('role','authenticated','aal','aal1','sub',
  (select x from unnest(private.role_holders('super_admin')) x limit 1))::text, true);
set local role authenticated;
do $$ begin
  if not public.moderate_comment(current_setting('test.comment_id')::uuid,'deleted','other','test removal',gen_random_uuid()) then raise exception 'Admin deletion failed'; end if;
  if not exists(select 1 from public.public_comments where id=current_setting('test.comment_id')::uuid
    and delete_tombstone and body='[Komentar dihapus oleh admin]') then raise exception 'Missing parent tombstone'; end if;
  if not exists(select 1 from public.public_comments where id=current_setting('test.reply_id')::uuid) then raise exception 'Reply removed by parent deletion'; end if;
  perform public.moderate_comment(current_setting('test.reply_id')::uuid,'deleted','other','test removal',gen_random_uuid());
  if exists(select 1 from public.public_comments where id=current_setting('test.reply_id')::uuid) then raise exception 'Deleted leaf remains public'; end if;
end $$;
reset role;
select 'Immediate publishing and admin deletion verified' as result;
rollback;
