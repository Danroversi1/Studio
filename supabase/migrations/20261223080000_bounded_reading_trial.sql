-- An opt-in window for an isolated generation. This migration starts no jobs
-- and issues no grants to spend. Existing schedules and desk limits stay as-is.
begin;

create table public.rehearsal_reading_trials (
  project_id uuid not null references public.projects(id) on delete cascade,
  generation uuid not null,
  schedule_version integer not null check (schedule_version>0),
  director_id uuid references auth.users(id) on delete set null,
  first_date date not null check (isfinite(first_date)),
  research_revision integer not null check (research_revision>0),
  home_revision integer not null check (home_revision>0),
  primary key (project_id,generation)
);
alter table public.rehearsal_reading_trials enable row level security;
revoke all on public.rehearsal_reading_trials from public,anon,authenticated,service_role;
alter table public.character_reasoning_limits
  add column trial_generation uuid,
  add foreign key (project_id,trial_generation) references public.rehearsal_reading_trials(project_id,generation),
  add check (trial_generation is null or daily_limit_cents between 0 and 4);

-- Both comparison-desk paths call the same predicate. This isolates the
-- scheduled allowance even after cancellation or a change in permission.
alter function public.character_reasoning_eligible(uuid,integer,date) rename to character_reasoning_budget_ready;
create function public.character_reasoning_eligible(p_project uuid,p_day integer,p_date date)
returns boolean language sql stable set search_path = '' as $$
  select not exists(select from public.character_reasoning_limits
      where project_id=p_project and trial_generation is not null)
    and public.character_reasoning_budget_ready(p_project,p_day,p_date)
$$;

-- Return 1..7 for the seven local mornings. Zero means wait. Eight means
-- expired. New York and UTC dates coincide during this entire window.
create function public.reading_trial_day(p_first date,p_at timestamptz)
returns integer language sql immutable strict set search_path = '' as $$
  select case
    when local_time >= (p_first+6) + time '12:00' then 8
    when local_time::date < p_first or local_time::time < time '04:00'
      or local_time::time >= time '12:00' then 0
    else local_time::date - p_first + 1 end
  from (select p_at at time zone 'America/New_York' as local_time) t
$$;

-- Stable frame revisions pin the participants and their rule revisions. Do
-- not spend a morning on a different approved pair or a withdrawn source.
create function public.reading_trial_frames(t public.rehearsal_reading_trials)
returns boolean language sql stable set search_path = '' as $$
  select count(*)=2 from public.approved_relationship_frames f where f.project_id=t.project_id
    and ((f.kind='research' and f.revision=t.research_revision)
      or (f.kind='home' and f.revision=t.home_revision))
$$;

-- Close only our own unchanged schedule. A delayed reconciliation cannot
-- cancel another experiment. Leave the trial, saved runs and attempt history.
create function public.close_reading_trial(t public.rehearsal_reading_trials)
returns void language plpgsql volatile set search_path = '' as $$
begin
  update public.rehearsal_schedules s set enabled=false,version=version+1
    where s.project_id=t.project_id and s.generation=t.generation and s.version=t.schedule_version
      and s.enabled_by=t.director_id and s.enabled
      and not exists(select from public.rehearsal_runs r where r.project_id=t.project_id and r.status='running');
end $$;

-- Turning off early is final too. Retire only the trial's own permission
-- and limit, even when a different director clicks Turn off. A later ordinary
-- schedule needs an explicit fresh start, with the old runs still available.
create function public.guard_reading_trial_change()
returns trigger language plpgsql set search_path = '' as $$
declare
  t public.rehearsal_reading_trials;
begin
  select * into t from public.rehearsal_reading_trials
    where project_id=old.project_id and generation=old.generation;
  if not found then return new; end if;
  if old.enabled and (new.enabled or new.generation<>old.generation) then
    raise exception 'End the scheduled trial first.' using errcode='PT409';
  end if;
  if new.enabled and new.generation=old.generation then
    raise exception 'The trial has ended. Start a new history first.' using errcode='PT409';
  end if;
  if not old.enabled or old.version<>t.schedule_version or old.enabled_by is distinct from t.director_id
    then return new; end if;
  -- The matching permission cascades. Never retire an unrelated grant.
  delete from public.character_reasoning_limits l
    where l.project_id=t.project_id and l.trial_generation=t.generation
    and not exists(select from public.rehearsal_reading_permissions p where p.project_id=t.project_id
      and (p.generation,p.schedule_version,p.director_id)
        is distinct from (t.generation,t.schedule_version,t.director_id));
  return new;
end $$;
create trigger guard_reading_trial_change before update of enabled,generation on public.rehearsal_schedules
  for each row execute function public.guard_reading_trial_change();

-- Only a terminal result on the seventh date closes the trial early.
-- The job already holds the schedule lock when finishing. This trigger is
-- inert for all other generations, including the preceding baseline.
create function public.finish_reading_trial()
returns trigger language plpgsql set search_path = '' as $$
declare
  t public.rehearsal_reading_trials;
begin
  select * into t from public.rehearsal_reading_trials where project_id=new.project_id
    and generation=new.generation and first_date+6=new.run_date;
  if found then perform public.close_reading_trial(t); end if;
  return null;
end $$;
create trigger finish_reading_trial after update of status on public.rehearsal_runs
  for each row when (old.status='running' and new.status in ('complete','failed'))
  execute function public.finish_reading_trial();

-- Keep the existing lease, monotonic clock, replay and event guards intact.
-- Route API access to the previous claim body through the two guards below.
alter function public.rehearsal_claim(uuid,uuid) rename to rehearsal_claim_slot;
revoke all on function public.rehearsal_claim_slot(uuid,uuid) from public,anon,authenticated,service_role;
-- Keep the original entry point for manual preparation and older servers.
-- It can never consume a trial slot, even from a stale tab.
create function public.rehearsal_claim(p_project uuid,p_generation uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if exists(select from public.rehearsal_reading_trials where project_id=p_project and generation=p_generation)
    then return null; end if;
  return public.rehearsal_claim_slot(p_project,p_generation);
end $$;

create function public.rehearsal_claim_scheduled(p_project uuid,p_generation uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  t public.rehearsal_reading_trials;
  n integer;
  stamp timestamptz;
  slot jsonb;
begin
  perform 1 from public.rehearsal_schedules where project_id=p_project and generation=p_generation
    and enabled for update;
  if not found then return null; end if;
  select * into t from public.rehearsal_reading_trials where project_id=p_project and generation=p_generation;
  if found then
    if not exists(select from public.rehearsal_schedules where project_id=p_project and version=t.schedule_version
        and enabled_by=t.director_id) then return null; end if;
    stamp := clock_timestamp();
    n := public.reading_trial_day(t.first_date,stamp);
    if n=8 then
      -- A missing last slot or a crashed worker never buys an eighth date.
      update public.rehearsal_runs set status='failed',lease=null,finished_at=stamp,
        error='Preparation expired before it finished.'
        where project_id=p_project and generation=p_generation and status='running'
          and started_at<=stamp-interval '10 minutes';
      perform public.close_reading_trial(t);
      return null;
    end if;
    if n=0 or not public.reading_trial_frames(t) then return null; end if;
    -- A wait for clock or membership locks may cross noon. Roll back just
    -- the tentative claim if it outlives its original morning.
    begin
      slot := public.rehearsal_claim_slot(p_project,p_generation);
      if slot is not null and (public.reading_trial_day(t.first_date,clock_timestamp())<>n
          or (slot->>'run_date')::date<>t.first_date+(n-1) or not public.reading_trial_frames(t)) then
        raise exception 'Morning changed during claim' using errcode='PT410';
      end if;
      return slot;
    exception when sqlstate 'PT410' then return null;
    end;
  end if;
  return public.rehearsal_claim_slot(p_project,p_generation);
end $$;

-- Check the exact dated slot again at reservation. The existing one-run-per-
-- generation/date constraint and unique (run,kind,as_hub) mean at most
-- 7 dates x 2 meeting kinds x 2 sides = 28 one-cent reservations, even if a
-- worker loses its lease. Previously saved outcomes cannot be requested again.
alter function public.reserve_rehearsal_reading(uuid,uuid,text,integer,uuid,uuid,integer,integer)
  rename to reserve_rehearsal_side;
revoke all on function public.reserve_rehearsal_side(uuid,uuid,text,integer,uuid,uuid,integer,integer)
  from public,anon,authenticated,service_role;
create function public.reserve_rehearsal_reading(
  p_run uuid,p_lease uuid,p_kind text,p_revision integer,
  p_actor uuid,p_partner uuid,p_actor_revision integer,p_partner_revision integer
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  t public.rehearsal_reading_trials;
  job record;
  trial uuid;
  n integer;
  payload jsonb;
begin
  select r.project_id,r.run_date,r.generation,s.version,s.enabled_by into job
    from public.rehearsal_runs r join public.rehearsal_schedules s on s.project_id=r.project_id
      and s.generation=r.generation and s.enabled
    where r.id=p_run and r.status='running' and r.lease=p_lease for update of s;
  if not found then return null; end if;
  select trial_generation into trial from public.character_reasoning_limits where project_id=job.project_id;
  select * into t from public.rehearsal_reading_trials where project_id=job.project_id and generation=job.generation;
  if found then
    if trial is distinct from job.generation or job.version<>t.schedule_version or job.enabled_by is distinct from t.director_id
      or not public.reading_trial_frames(t) then return null; end if;
    n := public.reading_trial_day(t.first_date,clock_timestamp());
    if n not between 1 and 7 or job.run_date<>t.first_date+(n-1) then return null; end if;
  elsif trial is not null then return null;
  end if;
  begin
    payload := public.reserve_rehearsal_side(p_run,p_lease,p_kind,p_revision,
      p_actor,p_partner,p_actor_revision,p_partner_revision);
    -- The reservation takes further locks. Recheck after waiting and unwind
    -- both the attempt and the counter before any private material leaves.
    if payload is not null and n is not null and
      (public.reading_trial_day(t.first_date,clock_timestamp())<>n or not public.reading_trial_frames(t)) then
      raise exception 'Morning changed during reservation' using errcode='PT410';
    end if;
    return payload;
  exception when sqlstate 'PT410' then return null;
  end;
end $$;

-- Expose dates and a version only. History is labelled from saved outcomes.
create function public.rehearsal_reading_window(p_project uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('first_date',t.first_date,'last_date',t.first_date+6,'version',s.version)
    from public.rehearsal_reading_trials t join public.rehearsal_schedules s using(project_id,generation)
    where s.project_id=p_project
      and (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is true
$$;
alter function public.rehearsal_reading_readiness(uuid) rename to rehearsal_reading_setup;
create function public.rehearsal_reading_readiness(p_project uuid)
returns text language plpgsql stable set search_path = '' as $$
declare
  t public.rehearsal_reading_trials;
  n integer;
begin
  select a.* into t from public.rehearsal_reading_trials a join public.rehearsal_schedules s using(project_id,generation)
    where s.project_id=p_project and s.enabled and s.version=a.schedule_version and s.enabled_by=a.director_id;
  if found then
    n := public.reading_trial_day(t.first_date,statement_timestamp());
    if n=8 then return 'trial_expired'; end if;
    if not public.reading_trial_frames(t) then return 'no_frames'; end if;
    if n=0 then return 'trial_pending'; end if;
  end if;
  return public.rehearsal_reading_setup(p_project);
end $$;

revoke all on function public.character_reasoning_eligible(uuid,integer,date),
  public.character_reasoning_budget_ready(uuid,integer,date),
  public.reading_trial_day(date,timestamptz),public.reading_trial_frames(public.rehearsal_reading_trials),
  public.close_reading_trial(public.rehearsal_reading_trials),public.finish_reading_trial(),
  public.guard_reading_trial_change(),public.rehearsal_claim_scheduled(uuid,uuid),
  public.rehearsal_claim(uuid,uuid),public.reserve_rehearsal_reading(uuid,uuid,text,integer,uuid,uuid,integer,integer),
  public.rehearsal_reading_window(uuid),public.rehearsal_reading_readiness(uuid),public.rehearsal_reading_setup(uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.rehearsal_claim(uuid,uuid),public.rehearsal_claim_scheduled(uuid,uuid),
  public.reserve_rehearsal_reading(uuid,uuid,text,integer,uuid,uuid,integer,integer) to service_role;
grant execute on function public.rehearsal_reading_window(uuid) to authenticated;
commit;
