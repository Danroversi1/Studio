-- A director can stage this policy independently of scheduling and reading
-- authorization. A missing row means off. Never alter the current generation.
begin;

create table public.rehearsal_route_settings (
  project_id uuid primary key references public.projects(id) on delete cascade,
  version integer not null check (version > 0),
  enabled boolean not null default false,
  pinned_generation uuid,
  pinned_enabled boolean not null default false,
  check (pinned_generation is not null or not pinned_enabled)
);
alter table public.rehearsal_route_settings enable row level security;
revoke all on public.rehearsal_route_settings from public, anon, authenticated, service_role;
grant select on public.rehearsal_route_settings to authenticated, service_role;
create policy rehearsal_route_directors on public.rehearsal_route_settings for select to authenticated
  using ((public.my_project_capabilities(project_id)->>'can_approve_canonical')::boolean);

-- Evaluate both rows in one snapshot. Pausing, disabling or re-enabling an
-- existing schedule keeps the same generation, so cannot adopt a staged change.
create view public.rehearsal_route_policy with (security_invoker = true) as
  select r.project_id, r.version, r.enabled, coalesce(s.version, 0) as schedule_version,
    case when s.generation is null then false
         when r.pinned_generation = s.generation then r.pinned_enabled
         else r.enabled end as current_enabled
  from public.rehearsal_route_settings r
  left join public.rehearsal_schedules s on s.project_id = r.project_id;
revoke all on public.rehearsal_route_policy from public, anon, authenticated, service_role;
grant select on public.rehearsal_route_policy to authenticated, service_role;

create function public.rehearsal_route_save(
  p_project uuid, p_version integer, p_schedule_version integer, p_enabled boolean
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  current_generation uuid;
  schedule_version integer;
  next_version integer;
begin
  perform public.studio_require(p_project, 4, 'change route learning');
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
    raise exception 'Only a director may change route learning.' using errcode = '42501';
  end if;
  if p_enabled is null or p_version is null or p_version < 0 or
      p_schedule_version is null or p_schedule_version < 0 then
    raise exception 'Invalid learning preference.' using errcode = '22023';
  end if;

  -- Serialize against explicit restarts. Before a schedule exists, lock its
  -- parent to serialize with the first schedule's foreign key check.
  select generation, version into current_generation, schedule_version
    from public.rehearsal_schedules where project_id = p_project for share;
  if not found then
    perform 1 from public.projects where id = p_project for update;
    if exists (select from public.rehearsal_schedules where project_id = p_project) then
      raise exception 'Refresh the schedule before saving.' using errcode = 'PT409';
    end if;
  end if;
  if coalesce(schedule_version, 0) <> p_schedule_version then
    raise exception 'Refresh the schedule before saving.' using errcode = 'PT409';
  end if;
  -- A concurrent withdrawal of director access must win before the save.
  perform 1 from public.project_members m join public.projects p on p.id = m.project_id
    where m.project_id = p_project and m.user_id = auth.uid() and m.accepted_at is not null
      and m.can_approve_creative and public.studio_level_rank(m.access_level) >= 4
      and p.status <> 'deleted' for share of m, p;
  if not found then
    raise exception 'Director access changed.' using errcode = '42501';
  end if;
  if p_version = 0 then
    insert into public.rehearsal_route_settings(project_id, version, enabled, pinned_generation)
      values (p_project, 1, p_enabled, current_generation)
      on conflict do nothing returning version into next_version;
  else
    -- Preserve the existing generation's effective choice across repeated edits.
    update public.rehearsal_route_settings r set
      pinned_enabled = case when current_generation is null then false
                            when r.pinned_generation = current_generation then r.pinned_enabled
                            else r.enabled end,
      pinned_generation = current_generation, enabled = p_enabled, version = r.version + 1
      where r.project_id = p_project and r.version = p_version returning r.version into next_version;
  end if;
  if next_version is null then
    raise exception 'Refresh the learning preference before saving.' using errcode = 'PT409';
  end if;
  return next_version;
end $$;
revoke all on function public.rehearsal_route_save(uuid,integer,integer,boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.rehearsal_route_save(uuid,integer,integer,boolean) to authenticated;
commit;
