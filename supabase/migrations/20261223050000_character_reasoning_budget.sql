-- This separate, conservative request allowance is off for every film.
-- Provisioning is outside the application. No row or zero cents means no calls.
-- Each admitted individual request consumes one cent, including failed calls.
-- The ordinary monthly budget and actual provider charges remain independent.
begin;
create table public.character_reasoning_limits (
  project_id uuid primary key references public.projects(id) on delete cascade,
  daily_limit_cents integer not null default 0 check (daily_limit_cents >= 0),
  reserved_on date,
  reserved_cents integer not null default 0 check (reserved_cents >= 0),
  check (reserved_cents = 0 or reserved_on is not null)
);
alter table public.character_reasoning_limits enable row level security;
revoke all on public.character_reasoning_limits from public,anon,authenticated,service_role;

-- Shared, read-only predicate. Only the wrappers below supply the calendar day.
create function public.character_reasoning_eligible(p_project uuid,p_day integer,p_date date)
returns boolean language plpgsql stable set search_path = '' as $$
begin
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true
     or not exists(select from public.projects where id=p_project and status='active')
     or p_day is distinct from public.timeline_world_day(p_project) then
    return false;
  end if;
  if not exists (
    select from public.character_reasoning_limits where project_id=p_project
      and daily_limit_cents>0 and (reserved_on is null or reserved_on<p_date
        or (reserved_on=p_date and reserved_cents<daily_limit_cents))
  ) then return false; end if;
  return (public.my_ai_budget(p_project)->>'available')::boolean is true;
end $$;
revoke all on function public.character_reasoning_eligible(uuid,integer,date)
  from public,anon,authenticated,service_role;

-- Display only. This does not reserve funds or guarantee the subsequent call.
create function public.character_reasoning_available(p_project uuid,p_day integer)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.character_reasoning_eligible(p_project,p_day,
    (statement_timestamp() at time zone 'America/New_York')::date)
$$;

create function public.reserve_character_reasoning(p_project uuid,p_day integer)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  today date;
begin
  -- Check and hold current authority before touching a project's private limit.
  perform 1 from public.project_members where project_id=p_project and user_id=auth.uid()
    and accepted_at is not null and project_role='director' and can_approve_creative
    and public.studio_level_rank(access_level)>=4 for share;
  if not found then return false; end if;

  -- All requests for this film serialize here, including its first request of
  -- a new calendar day. Never create a setting in response to a client call.
  perform 1 from public.character_reasoning_limits
    where project_id=p_project and daily_limit_cents>0 for update;
  if not found then return false; end if;

  -- Coordinate with the story clock and budget edits without initializing a
  -- missing clock. Guard the FK parent until a first-day insert is ruled out.
  perform 1 from public.sim_settings where project_id=p_project for share;
  if not found then
    perform 1 from public.projects where id=p_project for update;
    perform 1 from public.sim_settings where project_id=p_project for share;
  else
    perform 1 from public.projects where id=p_project for share;
  end if;

  -- Use the wall clock *after* waiting for locks, even across New York midnight.
  today := (clock_timestamp() at time zone 'America/New_York')::date;
  if not public.character_reasoning_eligible(p_project,p_day,today) then return false; end if;
  update public.character_reasoning_limits set
    reserved_cents=case when reserved_on=today then reserved_cents+1 else 1 end,
    reserved_on=today
  where project_id=p_project;
  return found;
end $$;

revoke all on function public.character_reasoning_available(uuid,integer),
  public.reserve_character_reasoning(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.character_reasoning_available(uuid,integer),
  public.reserve_character_reasoning(uuid,integer) to authenticated;
commit;
