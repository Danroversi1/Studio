-- A snapshot for display only. No locks, reservations, credentials, private
-- character text or balances. Only reserve_rehearsal_reading can admit a side.
begin;

create function public.rehearsal_reading_readiness(p_project uuid)
returns text language plpgsql stable set search_path = '' as $$
declare
  schedule public.rehearsal_schedules;
  permission public.rehearsal_reading_permissions;
  allowance public.character_reasoning_limits;
  today date := (statement_timestamp() at time zone 'America/New_York')::date;
  relationships jsonb;
begin
  select * into schedule from public.rehearsal_schedules where project_id=p_project;
  if not found or not schedule.enabled then return 'schedule_off'; end if;
  if not exists(select from public.projects where id=p_project and status='active') then return 'inactive'; end if;
  if exists(select from public.sim_settings where project_id=p_project and paused) then return 'paused'; end if;

  select * into permission from public.rehearsal_reading_permissions where project_id=p_project;
  if not found then return 'permission_missing'; end if;
  if permission.generation<>schedule.generation or permission.schedule_version<>schedule.version
    or permission.director_id is distinct from schedule.enabled_by then return 'schedule_changed'; end if;
  if not exists(select from public.project_members where project_id=p_project and user_id=schedule.enabled_by
    and project_role='director' and accepted_at is not null and can_approve_creative
    and public.studio_level_rank(access_level)>=4) then return 'director_ineligible'; end if;

  select * into allowance from public.character_reasoning_limits where project_id=p_project;
  if not found or allowance.daily_limit_cents=0 then return 'daily_off'; end if;
  if allowance.reserved_on>today or
    (allowance.reserved_on=today and allowance.reserved_cents>=allowance.daily_limit_cents)
    then return 'daily_exhausted'; end if;
  if (public.studio_ai_budget_usd(p_project)-public.studio_ai_spent_month_usd(p_project)>=0.25)
    is not true then return 'monthly_limit'; end if;

  -- Only a new opening can introduce a frame. On a continuation at least
  -- one current approval must still match the latest completed parent.
  select result#>'{seed,relationships}' into relationships from public.rehearsal_runs
    where project_id=p_project and generation=schedule.generation and status='complete'
    order by run_date desc limit 1;
  if found and (relationships @> '{"version":1,"frames":[{}]}') is not true then return 'unframed'; end if;
  if not exists (
    select from public.approved_relationship_frames f where f.project_id=p_project and
      (relationships is null or relationships->'frames' @> jsonb_build_array(jsonb_build_object(
        'kind',f.kind,'revision',f.revision,'hub',f.hub_id,'other',f.other_id,'concern',f.concern_id,
        'hubRevision',f.hub_revision,'otherRevision',f.other_revision,'policy',f.policy)))
  ) then return 'no_frames'; end if;
  return 'ready';
end $$;

-- The signed-in director sees the current schedule, never a worker lease.
create function public.rehearsal_reading_status(p_project uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
    return null;
  end if;
  return public.rehearsal_reading_readiness(p_project);
end $$;

-- Diagnose a declined reservation for this live lease only. 'ready' means
-- no schedule-wide block was found. Individual checks may still have failed.
create function public.rehearsal_reading_denial(p_run uuid,p_lease uuid)
returns text language sql stable security definer set search_path = '' as $$
  select public.rehearsal_reading_readiness(r.project_id)
  from public.rehearsal_runs r
  join public.rehearsal_schedules s on s.project_id=r.project_id and s.generation=r.generation
  where r.id=p_run and r.status='running' and r.lease=p_lease
    and r.run_date=(statement_timestamp() at time zone 'UTC')::date
    and r.started_at<=statement_timestamp() and r.started_at>statement_timestamp()-interval '10 minutes'
$$;

revoke all on function public.rehearsal_reading_readiness(uuid),public.rehearsal_reading_status(uuid),
  public.rehearsal_reading_denial(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.rehearsal_reading_status(uuid) to authenticated;
grant execute on function public.rehearsal_reading_denial(uuid,uuid) to service_role;
commit;
