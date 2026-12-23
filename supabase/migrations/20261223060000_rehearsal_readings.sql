-- One lease-bound exception to the worker's code-only view. No schedule,
-- budget or permission is created by this migration. Funding a director's
-- manual experiment alone never authorizes the scheduler.
begin;

create table public.rehearsal_reading_permissions (
  project_id uuid primary key references public.character_reasoning_limits(project_id) on delete cascade,
  generation uuid not null,
  schedule_version integer not null check (schedule_version > 0),
  director_id uuid not null references auth.users(id) on delete cascade,
  foreign key (project_id) references public.rehearsal_schedules(project_id) on delete cascade
);

-- One meeting of each kind per run. Stable across lease rotation, failures,
-- actor substitutions and reversals. No request, answer or profile is retained.
create table public.rehearsal_reading_attempts (
  run_id uuid not null references public.rehearsal_runs(id) on delete cascade,
  kind text not null check (kind in ('research','home')),
  revision integer not null check (revision > 0),
  actor_id uuid not null,
  as_hub boolean not null,
  primary key (run_id,kind,actor_id),
  unique (run_id,kind,as_hub)
);
alter table public.rehearsal_reading_permissions enable row level security;
alter table public.rehearsal_reading_attempts enable row level security;
revoke all on public.rehearsal_reading_permissions,public.rehearsal_reading_attempts
  from public,anon,authenticated,service_role;

create function public.reserve_rehearsal_reading(
  p_run uuid,p_lease uuid,p_kind text,p_revision integer,
  p_actor uuid,p_partner uuid,p_actor_revision integer,p_partner_revision integer
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  permission public.rehearsal_reading_permissions;
  job public.rehearsal_runs;
  frame public.approved_relationship_frames;
  gate record;
  stamp timestamptz;
  today date;
  fade_rate integer;
  active boolean;
  payload jsonb;
begin
  -- Serialize against schedule changes, claims and finishes. Re-read the
  -- lease below, after any wait. A new schedule version needs new permission.
  select a.* into permission
  from public.rehearsal_runs r
  join public.rehearsal_schedules s on s.project_id=r.project_id and s.generation=r.generation and s.enabled
  join public.rehearsal_reading_permissions a on a.project_id=s.project_id and a.generation=s.generation
    and a.schedule_version=s.version and a.director_id=s.enabled_by
  join public.project_members m on m.project_id=a.project_id and m.user_id=a.director_id
    and m.project_role='director' and m.accepted_at is not null and m.can_approve_creative
    and public.studio_level_rank(m.access_level)>=4
  where r.id=p_run and r.status='running' and r.lease=p_lease
  for update of s for share of a,m;
  if not found then return null; end if;

  -- Same counter and lock order as manual reservations. The ordinary gate
  -- then checks director authority, schedule, clock, pause and event revision.
  perform 1 from public.character_reasoning_limits where project_id=permission.project_id
    and daily_limit_cents>0 for update;
  if not found then return null; end if;
  select * into gate from public.rehearsal_gate(permission.project_id,permission.generation);
  if not found then return null; end if;
  select * into job from public.rehearsal_runs where id=p_run and lease=p_lease and status='running'
    and project_id=permission.project_id and generation=permission.generation
    and opening=gate.opening and beat_version=gate.beat_version for update;
  if not found or not exists (select from public.projects where id=permission.project_id and status='active')
    then return null; end if;

  -- The signed-in budget helper relies on auth.uid(). A worker has no such
  -- identity. Use its same 25-cent minimum against the actual film ledger.
  if (public.studio_ai_budget_usd(job.project_id)-public.studio_ai_spent_month_usd(job.project_id) >= 0.25)
      is not true then return null; end if;
  perform 1 from public.entities where project_id=job.project_id and id in (p_actor,p_partner)
    order by id for share;
  perform 1 from public.character_profiles where project_id=job.project_id and entity_id in (p_actor,p_partner)
    order by entity_id for share;
  select * into frame from public.approved_relationship_frames f
    where f.project_id=job.project_id and f.kind=p_kind and f.revision=p_revision
      and exists(select from public.character_rule_versions partner where partner.project_id=job.project_id
        and partner.character_id=p_partner and partner.revision=p_partner_revision and partner.day<=job.opening)
      and ((f.hub_id,f.other_id,f.hub_revision,f.other_revision)=(p_actor,p_partner,p_actor_revision,p_partner_revision)
        or (f.other_id,f.hub_id,f.other_revision,f.hub_revision)=(p_actor,p_partner,p_actor_revision,p_partner_revision));
  if not found then return null; end if;

  -- Never add interpretation to an unframed baseline. A newly changed
  -- relationship must first establish its own opening in the saved chain.
  if job.parent_id is null then
    if job.day<>job.opening then return null; end if;
  elsif not exists (
    select from public.rehearsal_runs prev where prev.id=job.parent_id and prev.project_id=job.project_id
      and prev.generation=job.generation and prev.status='complete' and prev.run_date<job.run_date and prev.day=job.day-1
      and prev.result @> jsonb_build_object('v',1,'project',prev.project_id,'generation',prev.generation,
        'id',prev.id,'day',prev.day,'runDate',prev.run_date::text)
      and prev.result#>'{seed,relationships}' @> jsonb_build_object('version',1,'frames',
        jsonb_build_array(jsonb_build_object('kind',frame.kind,'revision',frame.revision,
          'hub',frame.hub_id,'other',frame.other_id,'hubRevision',frame.hub_revision,'otherRevision',frame.other_revision,
          'concern',frame.concern_id,'policy',frame.policy)))
  ) then return null; end if;

  -- The approved pair may outlast its initiating concern. Check the opening
  -- ledger only and fade through the actual rehearsal day.
  select fade into fade_rate from public.character_concerns where project_id=job.project_id
    and character_id=frame.other_id and id=frame.concern_id and root_id=id and action='open'
    and day<=job.opening and withdrawn_at is null for share;
  if not found then return null; end if;
  select action<>'resolve' and intensity>fade_rate::bigint*(job.day-day) into active
    from public.character_concerns where project_id=job.project_id and character_id=frame.other_id
      and root_id=frame.concern_id and day<=job.opening and withdrawn_at is null
    order by day desc,seq desc limit 1 for share;
  if active is not true then return null; end if;

  if exists (select from public.rehearsal_reading_attempts where run_id=p_run and kind=p_kind
      and revision<>p_revision) then return null; end if;
  -- No private frame prose, other observer, hidden information, corrections
  -- or descriptions of missing knowledge can enter the response.
  select jsonb_build_object('uid',permission.director_id,'rules',r.rules,
    'knows',r.knowledge->>'knows','suspects',r.knowledge->>'suspects') into payload
  from public.approved_character_rules r where r.project_id=job.project_id and r.character_id=p_actor
    and r.revision=p_actor_revision and r.day<=job.opening;
  if not found then return null; end if;

  stamp := clock_timestamp();
  if job.run_date<>(stamp at time zone 'UTC')::date or job.started_at>stamp
    or job.started_at<=stamp-interval '10 minutes' then return null; end if;
  today := (stamp at time zone 'America/New_York')::date;
  if not exists (select from public.character_reasoning_limits where project_id=job.project_id
    and (reserved_on is null or reserved_on<today or (reserved_on=today and reserved_cents<daily_limit_cents)))
    then return null; end if;
  insert into public.rehearsal_reading_attempts(run_id,kind,revision,actor_id,as_hub)
    values(p_run,p_kind,p_revision,p_actor,p_actor=frame.hub_id) on conflict do nothing;
  if not found then return null; end if;
  update public.character_reasoning_limits set reserved_on=today,
    reserved_cents=case when reserved_on=today then reserved_cents+1 else 1 end
    where project_id=job.project_id;
  return payload;
end $$;
revoke all on function public.reserve_rehearsal_reading(uuid,uuid,text,integer,uuid,uuid,integer,integer)
  from public,anon,authenticated,service_role;
grant execute on function public.reserve_rehearsal_reading(uuid,uuid,text,integer,uuid,uuid,integer,integer)
  to service_role;
commit;
