-- Private, opt-in rehearsal. The film clock is read only. A new generation starts
-- fresh without deleting the earlier director's history or reopening a UTC slot.
begin;

create table public.rehearsal_schedules (
  project_id uuid primary key references public.projects(id) on delete cascade,
  enabled boolean not null default false,
  version integer not null check (version > 0),
  generation uuid not null default gen_random_uuid(),
  enabled_by uuid references auth.users(id) on delete set null
);
create table public.rehearsal_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  generation uuid not null,
  run_date date not null,
  opening integer not null check (opening > 0),
  day integer not null check (day >= opening),
  beat_version integer not null check (beat_version >= 0),
  parent_id uuid references public.rehearsal_runs(id),
  status text not null check (status in ('running','complete','failed')),
  started_at timestamptz not null,
  finished_at timestamptz,
  lease uuid,
  result jsonb,
  error text,
  unique (project_id, generation, run_date),
  check ((status = 'running') = (lease is not null)),
  check ((status = 'running') = (finished_at is null)),
  check ((status = 'complete') = (result is not null)),
  check ((status = 'failed') = (error is not null))
);

alter table public.rehearsal_schedules enable row level security;
alter table public.rehearsal_runs enable row level security;
revoke all on public.rehearsal_schedules, public.rehearsal_runs from public, anon, authenticated, service_role;
grant select on public.rehearsal_schedules to authenticated;
grant select (id,project_id,generation,run_date,opening,day,beat_version,parent_id,status,
  started_at,finished_at,result,error) on public.rehearsal_runs to authenticated;
create policy rehearsal_schedule_directors on public.rehearsal_schedules for select to authenticated
  using ((public.my_project_capabilities(project_id)->>'can_approve_canonical')::boolean);
create policy rehearsal_run_directors on public.rehearsal_runs for select to authenticated
  using ((public.my_project_capabilities(project_id)->>'can_approve_canonical')::boolean);

-- Explicit worker reads also support installations with automatic grants off.
grant select on public.rehearsal_schedules, public.rehearsal_runs, public.rehearsal_beats,
  public.projects, public.ticker_series, public.ticker_points, public.sim_settings, public.entities,
  public.character_beats, public.market_stakes, public.bubble_snapshots, public.character_concerns,
  public.concern_influences, public.sim_char_states, public.sim_state_changes, public.relationship_arcs,
  public.bubble_settings, public.character_temperaments, public.sim_rules, public.society_point_revisions
  to service_role;
do $$ begin
  if to_regclass('public.character_perspectives') is not null then
    grant select on public.character_perspectives to service_role;
  end if;
end $$;

create function public.rehearsal_schedule_save(
  p_project uuid, p_version integer, p_enabled boolean, p_reset boolean
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := public.studio_require(p_project, 4, 'change daily rehearsals');
  next_version integer;
begin
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
    raise exception 'Only a director may schedule rehearsals.' using errcode = '42501';
  end if;
  if p_enabled is null or p_reset is null or p_version is null or p_version < 0 then
    raise exception 'Invalid schedule.' using errcode = '22023';
  end if;
  if p_version = 0 then
    insert into public.rehearsal_schedules(project_id,enabled,enabled_by,version)
    values (p_project,p_enabled,actor,1) on conflict do nothing returning version into next_version;
  else
    update public.rehearsal_schedules set enabled = p_enabled, enabled_by = actor, version = version+1,
      generation = case when p_reset then gen_random_uuid() else generation end
      where project_id = p_project and version = p_version returning version into next_version;
  end if;
  if next_version is null then
    raise exception 'The rehearsal schedule changed. Reload before saving.' using errcode = 'PT409';
  end if;
  -- Stop the old worker even if a director quickly switches off and back on.
  update public.rehearsal_runs set status = 'failed', lease = null, finished_at = clock_timestamp(),
    error = 'The rehearsal schedule changed during preparation.'
    where project_id = p_project and status = 'running';
  return next_version;
end $$;

-- Internal gate for both claim and finish. Serialize on the schedule before
-- locking the canonical clock. Never synthesize settings for a new film.
create function public.rehearsal_gate(p_project uuid, p_generation uuid)
returns table (opening integer, beat_version integer)
language plpgsql set search_path = '' as $$
declare
  s public.rehearsal_schedules;
  settings public.sim_settings;
begin
  select * into s from public.rehearsal_schedules where project_id = p_project for update;
  if not found or not s.enabled or s.generation is distinct from p_generation then return; end if;
  -- Same accepted membership and creative approval as my_project_capabilities.
  -- The cron job has no signed-in director, so use the authorizing member.
  perform 1 from public.project_members where project_id = p_project and user_id = s.enabled_by
    and accepted_at is not null and public.studio_level_rank(access_level) >= 4
    and can_approve_creative for share;
  if not found then return; end if;
  perform 1 from public.projects where id = p_project and status <> 'deleted' for share;
  if not found then return; end if;
  select * into settings from public.sim_settings where project_id = p_project for share;
  if not found then
    -- Before the first clock row, serialize with the first beat and clock insert.
    perform 1 from public.projects where id = p_project for update;
    select * into settings from public.sim_settings where project_id = p_project for share;
  end if;
  if settings.paused then return; end if;
  opening := coalesce(settings.clock_day,0) + 1;
  select b.version into beat_version from public.rehearsal_beats b
    where b.project_id = p_project and b.start_day = opening;
  beat_version := coalesce(beat_version,0);
  return next;
end $$;

create function public.rehearsal_claim(p_project uuid, p_generation uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  gate record;
  prior public.rehearsal_runs;
  job public.rehearsal_runs;
  stamp timestamptz;
  slot date;
begin
  select * into gate from public.rehearsal_gate(p_project,p_generation);
  if not found then return null; end if;
  stamp := clock_timestamp();
  slot := (stamp at time zone 'UTC')::date;
  update public.rehearsal_runs set status = 'failed', lease = null, finished_at = stamp,
    error = 'Preparation expired before it finished.'
    where project_id = p_project and generation = p_generation and status = 'running' and run_date < slot;

  select * into prior from public.rehearsal_runs
    where project_id = p_project and generation = p_generation and status = 'complete'
    order by run_date desc limit 1;
  if prior.run_date >= slot then return null; end if;

  -- A retry may replace an expired lease or a failed attempt, never a success.
  insert into public.rehearsal_runs as r
    (project_id,generation,run_date,opening,day,beat_version,parent_id,status,started_at,lease)
    values (p_project,p_generation,slot,gate.opening,greatest(gate.opening,prior.day+1),
      gate.beat_version,prior.id,'running',stamp,gen_random_uuid())
    on conflict (project_id,generation,run_date) do update set
      opening = excluded.opening, day = excluded.day, beat_version = excluded.beat_version,
      parent_id = excluded.parent_id, status = 'running', started_at = stamp, finished_at = null,
      lease = excluded.lease, error = null
    where r.status = 'failed' or (r.status = 'running' and r.started_at <= stamp - interval '10 minutes')
    returning * into job;
  if not found then return null; end if;
  return jsonb_build_object('id',job.id,'lease',job.lease,'run_date',job.run_date,'opening',job.opening,
    'day',job.day,'beat_version',job.beat_version,'parent_id',job.parent_id);
end $$;

create function public.rehearsal_finish(p_run uuid, p_lease uuid, p_result jsonb, p_error text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  job public.rehearsal_runs;
  gate record;
  stamp timestamptz;
  failure text;
begin
  select * into job from public.rehearsal_runs where id = p_run and status = 'running' and lease = p_lease;
  if not found then return false; end if;
  select * into gate from public.rehearsal_gate(job.project_id,job.generation);
  if not found then failure := 'This rehearsal is no longer scheduled or authorized.'; end if;
  -- A concurrent claim may have rotated the lease while we waited on the gate.
  select * into job from public.rehearsal_runs
    where id = p_run and status = 'running' and lease = p_lease for update;
  if not found then return false; end if;
  stamp := clock_timestamp();
  if job.run_date <> (stamp at time zone 'UTC')::date or job.started_at <= stamp - interval '10 minutes' then
    failure := 'Preparation expired before it finished.';
  elsif failure is null and (job.opening <> gate.opening or job.beat_version <> gate.beat_version) then
    failure := 'The open day or director events changed during preparation.';
  elsif p_error is not null or jsonb_typeof(p_result) is distinct from 'object'
      or p_result->'v' is distinct from '1'::jsonb then
    -- Never persist a provider, transport or database error message.
    failure := 'Studio could not prepare this rehearsal. Try again.';
  end if;
  update public.rehearsal_runs set status = case when failure is null then 'complete' else 'failed' end,
    finished_at = stamp, lease = null, result = case when failure is null then p_result end, error = failure
    where id = job.id;
  return failure is null;
end $$;

revoke all on function public.rehearsal_schedule_save(uuid,integer,boolean,boolean),
  public.rehearsal_gate(uuid,uuid), public.rehearsal_claim(uuid,uuid),
  public.rehearsal_finish(uuid,uuid,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.rehearsal_schedule_save(uuid,integer,boolean,boolean) to authenticated;
grant execute on function public.rehearsal_claim(uuid,uuid),public.rehearsal_finish(uuid,uuid,jsonb,text)
  to service_role;
commit;
