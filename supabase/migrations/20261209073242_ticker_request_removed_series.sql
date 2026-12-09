-- STUDIO — the Ticker: a market picked from the open-markets list leaves the board once its
-- post is drafted. The post must still be rewritable from feedback, so a run may be requested
-- for a number that is off the board when a post drafted from it exists.
begin;

create or replace function public.ticker_request(p_project uuid, p_series uuid, p_day date)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_run uuid;
begin
  v_uid := public.studio_require(p_project, 3, 'write a ticker post');
  -- A number taken off the board can't get a new post, but a post already drafted from it
  -- can still be rewritten.
  if not exists (select 1 from public.ticker_series s where s.id = p_series and s.project_id = p_project
                 and (s.archived_at is null or exists (select 1 from public.ticker_posts p where p.series_id = s.id))) then
    raise exception 'That number isn''t on the board.' using errcode = 'PT404';
  end if;
  if not exists (select 1 from public.ticker_points where series_id = p_series and day = p_day) then
    raise exception 'There is no reading for that day yet. Refresh the board first.' using errcode = '22023';
  end if;
  if exists (select 1 from public.agent_runs where project_id = p_project and task_type = 'ticker' and status in ('queued', 'running')
             and created_at > now() - interval '2 minutes' and input_payload ->> 'series_id' = p_series::text) then
    raise exception 'A post about that number is still being written.' using errcode = 'PT409';
  end if;
  if public.studio_ai_budget_usd(p_project) - public.studio_ai_spent_month_usd(p_project) < 0.05 then
    raise exception 'The team has used this month''s AI budget. Ask your Executive Producer.' using errcode = 'PT402';
  end if;
  insert into public.agent_runs (project_id, domain, status, task_type, input_payload, model_provider, prompt_version, requested_by, started_at)
  values (p_project, 'writer', 'running', 'ticker', jsonb_build_object('series_id', p_series, 'day', p_day), 'anthropic', 'ticker-v1', v_uid, now())
  returning id into v_run;
  return v_run;
end $$;

commit;
