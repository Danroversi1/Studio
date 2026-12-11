-- STUDIO — the Ticker: record a post as on Instagram when Studio's attempt ended "failed" or
-- "unsure" but the post went up anyway (Instagram can refuse the publish request, e.g.
-- "action is blocked", and still publish). The server finds such posts on the account by
-- caption and records them here. Service role only.
begin;

create or replace function public.ticker_publish_reconcile(p_publish uuid, p_media text, p_permalink text, p_posted_at timestamptz default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare u public.ticker_publishes;
begin
  select * into u from public.ticker_publishes where id = p_publish for update;
  if u.id is null or u.status not in ('failed', 'unsure') then raise exception 'Nothing to record.' using errcode = 'PT409'; end if;
  if exists (select 1 from public.ticker_publishes where post_id = u.post_id and status in ('uploading', 'publishing', 'posted')) then
    raise exception 'This post already has an attempt on record.' using errcode = 'PT409';
  end if;
  update public.ticker_publishes set status = 'posted', media_id = left(p_media, 100),
         permalink = case when p_permalink ~ '^https://' then left(p_permalink, 400) end,
         error = null, posted_at = coalesce(least(p_posted_at, now()), now()), updated_at = now()
   where id = p_publish;
  delete from public.ticker_publish_images where publish_id = p_publish;
end $$;

revoke all on function public.ticker_publish_reconcile(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.ticker_publish_reconcile(uuid, text, text, timestamptz) to service_role;

commit;
