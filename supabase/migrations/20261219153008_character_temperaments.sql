-- Resting targets are independent of opening scores and daily emotional history.
begin;
create table public.character_temperaments (
  project_id uuid not null references public.projects on delete cascade,
  character_id uuid not null references public.entities on delete cascade,
  version integer not null check (version > 0),
  day integer not null check (day > 0),
  stress integer not null check (stress between -100 and 100),
  happiness integer not null check (happiness between -100 and 100),
  recovery integer not null check (recovery between 0 and 50),
  threshold integer not null check (threshold between 20 and 100),
  rationale text not null check (length(rationale) between 1 and 500 and rationale ~ '[^[:space:]]'),
  authored_by uuid,
  created_at timestamptz not null default now(),
  primary key (project_id, character_id, version)
);
alter table public.character_temperaments enable row level security;
revoke all on public.character_temperaments from public,anon,authenticated;
grant select on public.character_temperaments to authenticated;
create policy temperament_read on public.character_temperaments for select to authenticated
 using ((public.my_project_capabilities(project_id)->>'can_approve_canonical')::boolean);

create function public.temperament_save(p_project uuid,p_character uuid,p_day integer,
  p_version integer,p_stress integer,p_happiness integer,p_recovery integer,
  p_threshold integer,p_rationale text)
returns integer language plpgsql security definer set search_path='' as $$
declare
  uid uuid;
  previous integer;
begin
  uid:=public.studio_require(p_project,4,'edit temperament');
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true
  then raise exception 'Director required' using errcode='42501'; end if;
  perform public.sim_settings_row(p_project);
  perform 1 from public.sim_settings where project_id=p_project for update;
  if p_day is null or p_day is distinct from public.timeline_world_day(p_project)
  then raise exception 'Day changed'; end if;
  perform 1 from public.entities where project_id=p_project and id=p_character
   and kind='character' and archived_at is null and status<>'archived'
   and metadata->>'cast_role' in ('protagonist','antagonist','supporting') for update;
  if not found then raise exception 'Tracked character required'; end if;
  select coalesce(max(version),0) into previous from public.character_temperaments
   where project_id=p_project and character_id=p_character;
  if p_version is distinct from previous then raise exception 'Temperament changed'; end if;
  insert into public.character_temperaments(project_id,character_id,version,day,
    stress,happiness,recovery,threshold,rationale,authored_by)
  values(p_project,p_character,previous+1,p_day,p_stress,p_happiness,p_recovery,
    p_threshold,btrim(p_rationale),uid);
  return previous+1;
end $$;
revoke all on function public.temperament_save(uuid,uuid,integer,integer,integer,integer,integer,integer,text)
 from public,anon;
grant execute on function public.temperament_save(uuid,uuid,integer,integer,integer,integer,integer,integer,text)
 to authenticated;
commit;
