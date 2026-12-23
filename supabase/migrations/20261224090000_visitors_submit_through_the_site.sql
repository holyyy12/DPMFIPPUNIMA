-- Apply this only after the site version that sends visitorRpc() is live and
-- /api/health answers "serverKey":"ready". Older versions call these functions
-- with the public key and would stop accepting submissions.

do $$
declare v_function regprocedure;
begin
  for v_function in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'submit_ddas','prepare_ddas_upload','reply_ddas','rate_ddas','track_ddas','track_ddas_case',
      'submit_public_survey','report_public_comment','register_admin','allow_request')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', v_function);
    execute format('grant execute on function %s to service_role', v_function);
  end loop;
end $$;

-- Members comment with their own token, so the database counts for itself.
create index if not exists comments_author_recent on public.comments(author_profile_id, created_at desc);
create or replace function private.limit_comments() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if new.author_profile_id is not null and (select count(*) from public.comments
    where author_profile_id = new.author_profile_id and created_at > now() - interval '10 minutes') >= 20 then
    raise exception 'COMMENT_LIMIT';
  end if;
  return new;
end $$;
revoke all on function private.limit_comments() from public, anon, authenticated;
create trigger comments_limit before insert on public.comments
  for each row execute function private.limit_comments();

notify pgrst, 'reload schema';
