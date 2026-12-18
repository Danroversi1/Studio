-- A relationship is one character's view of another. Keep each direction independent.
create table public.relationship_arcs (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  project_id uuid not null references public.projects(id) on delete cascade,
  speaker uuid not null references public.entities(id) on delete cascade,
  partner uuid not null references public.entities(id) on delete cascade,
  day integer not null check (day > 0),
  trust integer not null check (trust between 0 and 100),
  respect integer not null check (respect between 0 and 100),
  affection integer not null check (affection between 0 and 100),
  resentment integer not null check (resentment between 0 and 100),
  reason text not null check (length(reason) between 1 and 450 and reason ~ '[^[:space:]]'),
  source_run uuid unique references public.agent_runs(id) on delete set null,
  stress_delta integer not null default 0 check(stress_delta between -10 and 10),
  approved_by uuid not null,
  created_at timestamptz not null default now(),
  check (speaker <> partner)
);
create index relationship_pair_day on public.relationship_arcs(project_id,speaker,partner,day desc,seq desc);
alter table public.relationship_arcs enable row level security;
revoke all on public.relationship_arcs from public,anon,authenticated;
grant select on public.relationship_arcs to authenticated;
create policy relationship_read on public.relationship_arcs for select to authenticated using(public.studio_level(project_id)>=3);

create function public.relationship_approve(p_project uuid,p_speaker uuid,p_partner uuid,p_day integer,
 p_trust integer,p_respect integer,p_affection integer,p_resentment integer,p_reason text,
 p_previous uuid,p_run uuid,p_stress integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid; latest public.relationship_arcs; result uuid; today integer;
begin
 uid := public.studio_require(p_project,4,'approve a relationship');
 if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
   raise exception 'Director approval required' using errcode='42501';
 end if;
 perform public.character_check(p_project,p_speaker);
 perform public.character_check(p_project,p_partner);
 if p_speaker=p_partner then raise exception 'Choose two characters' using errcode='22023'; end if;
 -- Serialize initial entries as well as changes. Never silently rebase an old proposal.
 perform pg_advisory_xact_lock(hashtextextended(p_speaker::text||p_partner::text,0));
 today := public.timeline_world_day(p_project);
 select * into latest from public.relationship_arcs where project_id=p_project and speaker=p_speaker
   and partner=p_partner order by day desc,seq desc limit 1;
 if latest.id is distinct from p_previous or p_day<coalesce(latest.day,1) or p_day>today then
   raise exception 'Refresh before approving. Use the latest recorded day or later.' using errcode='PT409';
 end if;
 if p_run is not null and not exists(select from public.agent_runs r where r.id=p_run and r.project_id=p_project
    and r.status='succeeded' and r.prompt_version='room-v1' and r.input_payload->>'entity_id'=p_speaker::text
    and r.input_payload->>'room_day'=p_day::text and r.output_payload->>'exercise'='confrontation'
    and r.output_payload->>'partner'=p_partner::text and (r.output_payload->>'previous') is not distinct from p_previous::text)
 then raise exception 'This take does not match the current pair' using errcode='22023'; end if;
 if p_stress<>0 and (p_day<>today or p_run is null or not exists(
    select from public.agent_runs where id=p_run and project_id=p_project and output_payload->>'responding'='true'
 ) or not exists(select from public.entities where id=p_speaker and metadata->>'cast_role' in ('protagonist','antagonist','supporting')))
 then raise exception 'Stress needs a tracked response on the open day' using errcode='22023'; end if;
 insert into public.relationship_arcs(project_id,speaker,partner,day,trust,respect,affection,resentment,reason,source_run,stress_delta,approved_by)
 values(p_project,p_speaker,p_partner,p_day,p_trust,p_respect,p_affection,p_resentment,btrim(p_reason),p_run,p_stress,uid) returning id into result;
 if p_stress<>0 then
   insert into public.sim_state_changes(project_id,character_id,day,kind,d_stress,d_happiness,note,created_by)
     values(p_project,p_speaker,p_day,'director',p_stress,0,'Relationship · '||btrim(p_reason),uid);
 end if;
 return result;
end $$;
revoke all on function public.relationship_approve(uuid,uuid,uuid,integer,integer,integer,integer,integer,text,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.relationship_approve(uuid,uuid,uuid,integer,integer,integer,integer,integer,text,uuid,uuid,integer) to authenticated;
