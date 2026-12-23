-- Installing this definition does not fund, schedule or run anything. The
-- operator must supply the closed history and both approved pair revisions.
begin;

create function public.provision_reading_trial(
  p_project uuid, p_previous uuid, p_version integer,
  p_hub uuid, p_peer uuid, p_partner uuid,
  p_research_revision integer, p_home_revision integer
) returns uuid language plpgsql volatile security invoker set search_path = '' as $$
declare
  director uuid;
  opening_day integer;
  frame public.approved_relationship_frames;
  pair_count integer := 0;
  fade_rate integer;
  active boolean;
  first_morning date;
  next_generation uuid := gen_random_uuid();
begin
  -- Claims, finishes and schedule changes all serialize on this row. Never
  -- retire a lease or switch off the previous generation in order to proceed.
  select enabled_by into director from public.rehearsal_schedules
    where project_id=p_project and generation=p_previous and version=p_version and not enabled
    for update;
  if not found or exists (select from public.rehearsal_runs where project_id=p_project and status='running')
    or exists (select from public.character_reasoning_limits where project_id=p_project)
    or exists (select from public.rehearsal_reading_permissions where project_id=p_project) then
    raise exception 'Check the closed schedule, running jobs and existing allowances.' using errcode='PT409';
  end if;

  perform 1 from public.project_members where project_id=p_project and user_id=director
    and accepted_at is not null and project_role='director' and can_approve_creative
    and public.studio_level_rank(access_level)>=4 for share;
  if not found then
    raise exception 'The schedule director is no longer eligible.' using errcode='42501';
  end if;
  perform 1 from public.projects where id=p_project and status='active' for share;
  if not found then raise exception 'The film must be active.' using errcode='PT409'; end if;

  -- Character and relationship approvals take this clock lock for update.
  -- Never initialize a clock or write any creative decisions from here.
  select clock_day+1 into opening_day from public.sim_settings
    where project_id=p_project and not paused for share;
  if not found then raise exception 'Check the film clock and pause state.' using errcode='PT409'; end if;
  perform 1 from public.entities where project_id=p_project and id in (p_hub,p_peer,p_partner)
    order by id for share;
  perform 1 from public.character_profiles where project_id=p_project and entity_id in (p_hub,p_peer,p_partner)
    order by entity_id for share;

  -- The approval view also checks tracked roles, distinct partners, and both
  -- pinned rule revisions against the current profiles. Drafts never qualify.
  for frame in
    select f.* from public.approved_relationship_frames f
    join public.approved_character_rules h on h.project_id=f.project_id and h.character_id=f.hub_id
      and h.revision=f.hub_revision and h.day<=opening_day
    join public.approved_character_rules o on o.project_id=f.project_id and o.character_id=f.other_id
      and o.revision=f.other_revision and o.day<=opening_day
    where f.project_id=p_project and f.hub_id=p_hub and p_peer<>p_partner
      and ((f.kind='research' and f.other_id=p_peer and f.revision=p_research_revision)
        or (f.kind='home' and f.other_id=p_partner and f.revision=p_home_revision))
    order by f.concern_id
  loop
    -- Lock the original concern before inspecting its latest valid entry.
    select fade into fade_rate from public.character_concerns
      where project_id=p_project and character_id=frame.other_id and id=frame.concern_id and root_id=id
        and action='open' and day<=opening_day and withdrawn_at is null for share;
    if not found then raise exception 'The opening concern changed.' using errcode='PT409'; end if;
    select action<>'resolve' and intensity>fade_rate::bigint*(opening_day-day) into active
      from public.character_concerns where project_id=p_project and character_id=frame.other_id
        and root_id=frame.concern_id and day<=opening_day and withdrawn_at is null
      order by day desc,seq desc limit 1 for share;
    if active is not true then
      raise exception 'Both partners need active opening concerns.' using errcode='PT409';
    end if;
    pair_count := pair_count+1;
  end loop;
  if pair_count<>2 then
    raise exception 'Review the cast and both current relationship approvals.' using errcode='PT409';
  end if;

  -- Calculate tomorrow after waiting for locks. Morning slots share their
  -- New York and UTC dates even if it is already tomorrow in UTC at setup.
  first_morning := (clock_timestamp() at time zone 'America/New_York')::date + 1;
  if not exists (select from public.rehearsal_runs where project_id=p_project and generation=p_previous
      and status='complete' and run_date<first_morning)
    or exists (select from public.rehearsal_runs where project_id=p_project and generation=p_previous
      and run_date>=first_morning) then
    raise exception 'Check the completed baseline and the next New York morning.' using errcode='PT409';
  end if;
  if (public.studio_ai_budget_usd(p_project)-public.studio_ai_spent_month_usd(p_project)>=0.25)
    is not true then
    raise exception 'The existing film budget is insufficient.' using errcode='PT409';
  end if;

  -- A new generation has no parent. Plain inserts fail atomically on any
  -- competing grant. In particular never raise or replace a desk allowance.
  update public.rehearsal_schedules set generation=next_generation,version=p_version+1,enabled=true
    where project_id=p_project and generation=p_previous and version=p_version and not enabled and enabled_by=director;
  if not found then raise exception 'The schedule changed.' using errcode='PT409'; end if;
  insert into public.rehearsal_reading_trials
    (project_id,generation,schedule_version,director_id,first_date,research_revision,home_revision)
    values (p_project,next_generation,p_version+1,director,first_morning,p_research_revision,p_home_revision);
  insert into public.character_reasoning_limits(project_id,daily_limit_cents,trial_generation)
    values (p_project,4,next_generation);
  insert into public.rehearsal_reading_permissions(project_id,generation,schedule_version,director_id)
    values (p_project,next_generation,p_version+1,director);
  return next_generation;
end $$;

revoke all on function public.provision_reading_trial(uuid,uuid,integer,uuid,uuid,uuid,integer,integer)
  from public,anon,authenticated,service_role;
commit;
