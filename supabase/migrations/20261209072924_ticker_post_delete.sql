-- STUDIO — the Ticker: delete a post that was set aside. Only a set-aside post can be
-- deleted, and never one that reached Instagram (its record is the proof it was posted).
begin;

create or replace function public.ticker_post_delete(p_project uuid, p_post uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare p public.ticker_posts;
begin
  perform public.studio_require(p_project, 3, 'delete a ticker post');
  select * into p from public.ticker_posts where id = p_post and project_id = p_project for update;
  if p.id is null then raise exception 'Post not found.' using errcode = 'PT404'; end if;
  if p.status <> 'rejected' then raise exception 'Set the post aside before deleting it.' using errcode = '22023'; end if;
  if exists (select 1 from public.ticker_publishes where post_id = p_post and status in ('posted', 'publishing', 'unsure')) then
    raise exception 'This post went to Instagram, so Studio keeps its record.' using errcode = '22023';
  end if;
  delete from public.ticker_posts where id = p_post;
end $$;

revoke all on function public.ticker_post_delete(uuid, uuid) from public, anon;
grant execute on function public.ticker_post_delete(uuid, uuid) to authenticated, service_role;

commit;
