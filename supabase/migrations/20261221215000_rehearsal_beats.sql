-- Private, fictional inputs for the rehearsal opened on a particular story day.
-- Store references to the cast and concerns, never copies of private profiles or scores.
begin;
create table public.rehearsal_beats (
  project_id uuid not null references public.projects(id) on delete cascade,
  start_day integer not null check (start_day > 0),
  version integer not null check (version > 0),
  beats jsonb not null check (jsonb_typeof(beats) = 'array'),
  primary key (project_id, start_day)
);
alter table public.rehearsal_beats enable row level security;
revoke all on public.rehearsal_beats from public, anon, authenticated;
grant select on public.rehearsal_beats to authenticated;
create policy rehearsal_director_read on public.rehearsal_beats for select to authenticated
  using ((public.my_project_capabilities(project_id)->>'can_approve_canonical')::boolean);

-- One change at a time. Only this function can write through the client roles.
create function public.rehearsal_change_beat(
  p_project uuid, p_start_day integer, p_version integer, p_add jsonb, p_remove uuid
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  uuid_pattern constant text := '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$';
  current_set public.rehearsal_beats;
  items jsonb;
  story_day integer;
  root_fade integer;
  latest_action text;
  event_level bigint;
  who text;
  people text[] := '{}';
  tagged text[] := '{}';
  link jsonb;
begin
  perform public.studio_require(p_project, 4, 'change director events');
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
    raise exception 'Director required' using errcode = '42501';
  end if;
  if num_nonnulls(p_add, p_remove) <> 1 then
    raise exception 'Add or remove one event.' using errcode = '22023';
  end if;

  -- Serialize first saves as well as later edits against each other and sim_day_close.
  -- Before a clock exists, guard its FK parent and recheck without creating settings.
  perform 1 from public.sim_settings where project_id = p_project for update;
  if not found then
    perform 1 from public.projects where id = p_project for update;
    perform 1 from public.sim_settings where project_id = p_project for update;
  end if;
  select * into current_set from public.rehearsal_beats where project_id = p_project and start_day = p_start_day;
  if p_start_day is distinct from public.timeline_world_day(p_project) or
     p_version is distinct from coalesce(current_set.version, 0) then
    raise exception 'The rehearsal changed. Reload before editing events.' using errcode = 'PT409';
  end if;
  items := coalesce(current_set.beats, '[]'::jsonb);

  if p_remove is not null then
    -- A withdrawn concern or archived cast member must never block removal.
    if not exists (select from jsonb_array_elements(items) b where b->>'id' = p_remove::text) then
      raise exception 'The event is no longer in this rehearsal.' using errcode = 'PT409';
    end if;
    select coalesce(jsonb_agg(b order by n), '[]') into items
      from jsonb_array_elements(items) with ordinality as t(b,n) where b->>'id' <> p_remove::text;
  else
    if jsonb_typeof(p_add) <> 'object' then
      raise exception 'Invalid director event.' using errcode = '22023';
    end if;
    if p_add - array['id','origin','basis','text','day','actors','intensity','links'] <> '{}'::jsonb
       or (p_add->>'id' ~ uuid_pattern) is not true
       or p_add->>'origin' is distinct from 'director' or p_add->>'basis' is distinct from 'fiction'
       or jsonb_typeof(p_add->'text') is distinct from 'string'
       or length(p_add->>'text') > 600 or p_add->>'text' !~ '[^[:space:]]'
       or jsonb_typeof(p_add->'day') is distinct from 'number'
       or p_add->>'day' !~ '^[1-9][0-9]{0,9}$'
       or jsonb_typeof(p_add->'intensity') is distinct from 'number'
       or p_add->>'intensity' not in ('1','2','3')
       or jsonb_typeof(p_add->'actors') is distinct from 'array'
       or jsonb_typeof(coalesce(p_add->'links','[]')) <> 'array' then
      raise exception 'Invalid director event.' using errcode = '22023';
    end if;
    if (p_add->>'day')::bigint - p_start_day not between 0 and 29 or
       (p_add->>'day')::bigint > 2147483647 or jsonb_array_length(p_add->'actors') = 0 then
      raise exception 'Choose a rehearsal day and at least one participant.' using errcode = '22023';
    end if;
    story_day := (p_add->>'day')::integer;
    for who in select jsonb_array_elements_text(p_add->'actors') loop
      if (who ~ uuid_pattern) is not true or who = any(people) then
        raise exception 'Invalid or repeated participant.' using errcode = '22023';
      end if;
      perform 1 from public.entities where project_id = p_project and id = who::uuid
        and kind = 'character' and status <> 'archived' and archived_at is null
        and metadata->>'cast_role' in ('protagonist','antagonist','supporting') for share;
      if not found then raise exception 'Participant unavailable.' using errcode = '22023'; end if;
      people := array_append(people, who);
    end loop;
    if exists (select from jsonb_array_elements(items) b where b->>'id' = p_add->>'id'
        or (b->'day' = p_add->'day' and b->'actors' ?| people)) or
       exists (select from public.sim_state_changes where project_id = p_project and day = story_day
         and character_id = any(people::uuid[])) then
      raise exception 'An event or score already occupies that slot.' using errcode = 'PT409';
    end if;

    for link in select jsonb_array_elements(p_add->'links') loop
      if jsonb_typeof(link) <> 'object' then
        raise exception 'Invalid concern link.' using errcode = '22023';
      end if;
      who := link->>'actor';
      if link - array['actor','concern','reading','detail'] <> '{}'::jsonb
         or (who = any(people)) is not true or who = any(tagged)
         or (link->>'concern' ~ uuid_pattern) is not true
         or (link->>'reading' in ('responsibility','threat','opportunity','doubt')) is not true
         or (link ? 'detail' and (jsonb_typeof(link->'detail') <> 'string'
             or link->>'detail' !~ '[^[:space:]]' or length(link->>'detail') > 160)) then
        raise exception 'Choose one valid reading per participant.' using errcode = '22023';
      end if;
      -- Follow the same history as concernsAt through the start, then fade
      -- to the event day. Lock the root as concern_approve does for edits.
      select fade into root_fade from public.character_concerns
        where project_id = p_project and character_id = who::uuid and id = (link->>'concern')::uuid
          and action = 'open' and withdrawn_at is null and day <= p_start_day for share;
      if not found then raise exception 'Concern unavailable.' using errcode = '22023'; end if;
      select action, intensity - root_fade::bigint * (story_day - day) into latest_action, event_level
        from public.character_concerns
        where project_id = p_project and character_id = who::uuid and root_id = (link->>'concern')::uuid
          and day <= p_start_day and withdrawn_at is null
        order by day desc, seq desc limit 1 for share;
      if not found or latest_action = 'resolve' or event_level <= 0 then
        raise exception 'Choose a concern still active on the event day.' using errcode = '22023';
      end if;
      tagged := array_append(tagged, who);
    end loop;
    select jsonb_agg(b order by (b->>'day')::integer, n) into items
      from jsonb_array_elements(items || jsonb_build_array(p_add)) with ordinality as t(b,n);
  end if;

  -- Keep an empty row after the last removal. An old first-save request remains stale.
  insert into public.rehearsal_beats(project_id, start_day, version, beats)
    values(p_project, p_start_day, p_version + 1, items)
    on conflict (project_id, start_day) do update set version = excluded.version, beats = excluded.beats;
  return p_version + 1;
end $$;
revoke all on function public.rehearsal_change_beat(uuid,integer,integer,jsonb,uuid) from public, anon;
grant execute on function public.rehearsal_change_beat(uuid,integer,integer,jsonb,uuid) to authenticated;
commit;
