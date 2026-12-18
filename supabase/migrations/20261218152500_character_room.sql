-- Additive. Keep workshop turns out of the profile proposal queue.
create table public.character_beats (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  project_id uuid not null references public.projects(id) on delete cascade,
  character_id uuid not null references public.entities(id) on delete cascade,
  day int not null check(day > 0),
  kind text not null check(kind in ('Commitment','Stake','Expression','Revelation','Exception','Transformation','Deception','Audience')),
  body text not null check(length(btrim(body)) between 1 and 1500),
  details jsonb not null default '{}' check(jsonb_typeof(details)='object' and length(details::text)<=5000),
  parent_id uuid references public.character_beats(id),
  source_run uuid unique references public.agent_runs(id) on delete set null,
  approved_by uuid not null,
  withdrawn_at timestamptz,
  withdrawn_by uuid,
  withdrawal_reason text,
  check (num_nonnulls(withdrawn_at, withdrawn_by, withdrawal_reason) in (0,3)),


  created_at timestamptz not null default now()
);
create index character_beats_order on public.character_beats(character_id,day,seq);
alter table public.character_beats enable row level security;
revoke all on public.character_beats from anon, authenticated, public;
grant select on public.character_beats to authenticated;
create policy beats_read on public.character_beats for select to authenticated using(public.studio_level(project_id)>=3);

create function public.room_record(p_project uuid,p_entity uuid,p_day int,p_kind text,p_body text,p_details jsonb,p_parent uuid,p_run uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid; result uuid;
begin
  uid := public.studio_require(p_project,4,'approve character history');
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
    raise exception 'Director approval required' using errcode='42501';
  end if;
  perform public.character_check(p_project,p_entity);
  if p_day > public.timeline_world_day(p_project) then raise exception 'Future day'; end if;
  if p_parent is not null and not exists(select from public.character_beats where id=p_parent and character_id=p_entity and project_id=p_project and kind='Commitment' and day<=p_day and withdrawn_at is null for update) then
    raise exception 'Unknown commitment';
  end if;
  if p_kind in ('Transformation','Stake') and p_parent is null then raise exception 'Choose a commitment'; end if;
  if p_kind in ('Commitment','Transformation','Stake') and
     (jsonb_typeof(p_details->'weight') is distinct from 'number' or (p_details->>'weight')::numeric not between (case when p_kind='Stake' then -100 else 0 end) and 100) then
    raise exception 'Invalid weight';
  end if;
  if p_run is not null and not exists(select from public.agent_runs where id=p_run and project_id=p_project
     and input_payload->>'entity_id'=p_entity::text and prompt_version='room-v1' and status='succeeded'
     and input_payload->>'room_day'=p_day::text) then raise exception 'Invalid source'; end if;
  insert into public.character_beats(project_id,character_id,day,kind,body,details,parent_id,source_run,approved_by)
    values(p_project,p_entity,p_day,p_kind,btrim(p_body),p_details,p_parent,p_run,uid) returning id into result;
  return result;
end $$;

create function public.room_request(p_project uuid,p_entity uuid,p_day int,p_mode text,p_message text)
returns uuid language plpgsql security definer set search_path='' as $$
declare run uuid;
begin
  if p_day is null or p_day not between 1 and public.timeline_world_day(p_project)
    or coalesce(p_mode,'') not in ('Interview','Diary','Rehearsal','What if') then raise exception 'Invalid rehearsal'; end if;
  -- Existing membership, character ownership, in-flight and budget checks.
  run := public.character_talk_request(p_project,p_entity,p_message);
  update public.agent_runs set prompt_version='room-v1',
    input_payload=input_payload || jsonb_build_object('room_day',p_day,'mode',p_mode) where id=run;
  return run;
end $$;

create function public.room_complete(p_run uuid,p_output jsonb,p_usage jsonb,p_cost numeric,p_model text)
returns void language plpgsql security definer set search_path='' as $$
declare r public.agent_runs;
begin
  select * into r from public.agent_runs where id=p_run for update;
  if r.id is null or r.status<>'running' or r.prompt_version is distinct from 'room-v1' then raise exception 'Unknown rehearsal'; end if;
  perform public.studio_record_ai_charge(r,p_usage,p_cost);
  update public.agent_runs set status='succeeded',completed_at=now(),model_name=p_model,token_usage=p_usage,output_payload=p_output where id=p_run;
end $$;
revoke all on function public.room_request(uuid,uuid,int,text,text), public.room_record(uuid,uuid,int,text,text,jsonb,uuid,uuid), public.room_complete(uuid,jsonb,jsonb,numeric,text) from public,anon,authenticated;
grant execute on function public.room_request(uuid,uuid,int,text,text),public.room_record(uuid,uuid,int,text,text,jsonb,uuid,uuid) to authenticated;
grant execute on function public.room_complete(uuid,jsonb,jsonb,numeric,text) to service_role;

-- A correction removes the record from every story day. Preserve the original
-- text, author and source. A linked commitment must be corrected child-first.
create function public.room_withdraw(p_project uuid,p_entity uuid,p_id uuid,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid;
begin
  uid := public.studio_require(p_project,4,'withdraw character history');
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
    raise exception 'Director approval required' using errcode='42501';
  end if;
  perform public.character_check(p_project,p_entity);
  if length(coalesce(p_reason,'')) > 600 or coalesce(p_reason,'') !~ '[^[:space:]]' then
    raise exception 'Give a reason up to 600 characters.' using errcode='22023';
  end if;
  perform 1 from public.character_beats where id=p_id and project_id=p_project
    and character_id=p_entity and withdrawn_at is null for update;
  if not found then raise exception 'No active record' using errcode='PT409'; end if;
  if exists(select from public.character_beats where parent_id=p_id and withdrawn_at is null) then
    raise exception 'Withdraw linked entries first' using errcode='PT409';
  end if;
  update public.character_beats set withdrawn_at=now(), withdrawn_by=uid,
    withdrawal_reason=btrim(p_reason) where id=p_id;
end $$;
revoke all on function public.room_withdraw(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.room_withdraw(uuid,uuid,uuid,text) to authenticated;
