-- One pinned news item leads the site. contents.featured has been there since
-- 0003 and already reaches both snapshots; until now nothing could set it.
-- Saving a text leaves the column alone, so an edit keeps the pin.
create or replace function public.pin_news(p_id uuid, p_pinned boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if private.has_active_admin_session() is not true then raise exception 'UNAUTHORIZED'; end if;
  if private.allows('content.publish.all') is not true then raise exception 'FORBIDDEN'; end if;
  if p_id is null or p_pinned is null then raise exception 'NOT_FOUND'; end if;
  -- Two people pinning at once must not leave two pins.
  perform pg_advisory_xact_lock(hashtextextended('dpm-pinned-news',0));
  if p_pinned then
    if not exists(select 1 from public.contents c join public.content_types t on t.id=c.content_type_id
      where c.id=p_id and t.key='berita' and c.deleted_at is null) then raise exception 'NOT_FOUND'; end if;
    if not exists(select 1 from public.contents where id=p_id and status='published' and visibility='public') then raise exception 'NOT_PUBLISHED'; end if;
    update public.contents set featured=false where featured and id<>p_id;
  end if;
  update public.contents set featured=p_pinned where id=p_id and deleted_at is null;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform public.append_audit_event('user',case when p_pinned then 'content.pin' else 'content.unpin' end,'content',p_id,'{}','success',null,gen_random_uuid());
  return jsonb_build_object('ok',true,'id',p_id);
end $$;
revoke all on function public.pin_news(uuid,boolean) from public, anon;
grant execute on function public.pin_news(uuid,boolean) to authenticated;

notify pgrst, 'reload schema';
