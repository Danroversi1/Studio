-- STUDIO — the Ticker: regenerate one slide of a post from feedback. The rewritten post is
-- saved by the server as a new version of the same post (checked again by code), and the
-- model call is charged to the film's AI budget like any other draft.
begin;

/** SERVICE ROLE ONLY. Saves a regenerated slide onto its post and records the cost in one step. */
create or replace function public.ticker_revise_complete(p_run uuid, p_post uuid, p_version integer, p_slides jsonb, p_checks jsonb, p_notes jsonb,
  p_usage jsonb, p_cost_usd numeric, p_model text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare r public.agent_runs; p public.ticker_posts;
begin
  select * into r from public.agent_runs where id = p_run for update;
  if r.id is null or r.task_type <> 'ticker' or r.status <> 'running' then raise exception 'Run not running.' using errcode = 'PT409'; end if;
  select * into p from public.ticker_posts where id = p_post and project_id = r.project_id for update;
  if p.id is null or p.series_id::text is distinct from (r.input_payload ->> 'series_id') then raise exception 'Post not found.' using errcode = 'PT404'; end if;
  if p.version <> p_version then raise exception 'Someone changed this post. Reload to see the latest.' using errcode = 'PT409'; end if;
  if jsonb_typeof(p_slides) <> 'array' or jsonb_array_length(p_slides) not between 1 and 6 then raise exception 'Bad slides.' using errcode = '22023'; end if;
  update public.ticker_posts set slides = p_slides, checks = coalesce(p_checks, '[]'::jsonb), notes = notes || coalesce(p_notes, '{}'::jsonb),
         version = version + 1, status = case when status = 'approved' then 'draft' else status end, model = left(p_model, 100), updated_at = now()
   where id = p_post;
  perform public.studio_record_ai_charge(r, p_usage, p_cost_usd);
  update public.agent_runs set status = 'succeeded', completed_at = now(), model_name = left(p_model, 100), token_usage = coalesce(p_usage, '{}'::jsonb),
         output_payload = jsonb_build_object('ticker_post_id', p_post, 'revised', true) where id = r.id;
  return p.version + 1;
end $$;

revoke all on function public.ticker_revise_complete(uuid, uuid, integer, jsonb, jsonb, jsonb, jsonb, numeric, text) from public, anon, authenticated;
grant execute on function public.ticker_revise_complete(uuid, uuid, integer, jsonb, jsonb, jsonb, jsonb, numeric, text) to service_role;

commit;
