-- STUDIO — Getting ready for character posts (Instagram carousels): who reported a story,
-- which reports are the same story, and how a character writes. Additive.
--
-- * Outlet: every World item now keeps the outlet that reported it (Google News gives it in
--   each item's <source>; earlier items are filled in from the " - Outlet" title ending).
-- * Stories: reports are grouped into stories by code when they're read (lib/knowledge/
--   stories.ts; no model). story_key only records HER corrections: reports she merged share
--   a key, and a report she split off carries 'solo:<id>'.
-- * Writing voice: optional character fields 'writing' (how they write for an audience),
--   'samples' (lines in their own words) and 'stress_voice' (how their voice changes with
--   stress). Stress now shapes everything written in a character's voice.
begin;

alter table public.knowledge_items add column if not exists outlet text check (outlet is null or length(outlet) <= 200);
alter table public.knowledge_items add column if not exists story_key text check (story_key is null or story_key ~ '^(solo|merge):[0-9a-f-]{36}$');

update public.knowledge_items i
   set outlet = left(btrim(substring(i.title from '\s[-–—]\s([^-–—]{2,60})$')), 200)
  from public.knowledge_sources s
 where s.id = i.source_id and s.adapter = 'rss' and s.feed_url like 'https://news.google.com/rss/search?%'
   and i.outlet is null and i.title ~ '\S\s[-–—]\s[^-–—]{2,60}$';

/** SERVICE ROLE ONLY. Stores fetched items, deduplicated by their key. Never removes items. */
create or replace function public.kb_feed_ingest(p_source uuid, p_items jsonb, p_meta jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.knowledge_sources; it jsonb; v_new integer := 0; v_changed integer := 0; r record; v_exists boolean;
begin
  select * into s from public.knowledge_sources where id = p_source and kind = 'feed' for update;
  if s.id is null then raise exception 'Feed not found.' using errcode = 'PT404'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 200 or length(p_items::text) > 3000000 then
    raise exception 'Too many items.' using errcode = '22023';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    continue when coalesce(it ->> 'key', '') = '' or coalesce(it ->> 'title', '') = '';
    v_exists := exists (select 1 from public.knowledge_items where source_id = s.id and dedupe_key = left(it ->> 'key', 500));
    select * into r from public.kb_put_item(s.project_id, s.id, left(it ->> 'key', 500), left(it ->> 'title', 500),
      case when (it ->> 'url') ~ '^https?://' then left(it ->> 'url', 2000) end, left(nullif(it ->> 'author', ''), 300),
      nullif(it ->> 'published_at', '')::timestamptz, left(coalesce(it ->> 'content', ''), 20000),
      case when coalesce(it ->> 'content', '') = '' then 'metadata_only' else 'summary' end);
    -- The outlet that reported it (Google News names it in <source>); kept beside the item.
    if nullif(btrim(it ->> 'outlet'), '') is not null then
      update public.knowledge_items set outlet = left(btrim(it ->> 'outlet'), 200)
       where id = r.item_id and outlet is distinct from left(btrim(it ->> 'outlet'), 200);
    end if;
    if not v_exists then v_new := v_new + 1; elsif r.changed then v_changed := v_changed + 1; end if;
  end loop;
  update public.knowledge_sources set status = 'connected', last_success_at = now(), last_error = null, failures = 0,
         next_refresh_at = now() + make_interval(hours => refresh_hours),
         title = case when title = feed_url and nullif(p_meta ->> 'title', '') is not null then left(p_meta ->> 'title', 300) else title end,
         url = coalesce(url, case when (p_meta ->> 'site_url') ~ '^https?://' then left(p_meta ->> 'site_url', 2000) end),
         http_etag = left(nullif(p_meta ->> 'etag', ''), 300), http_last_modified = left(nullif(p_meta ->> 'last_modified', ''), 100),
         updated_at = now()
   where id = s.id;
  return jsonb_build_object('new', v_new, 'changed', v_changed);
end $$;

create or replace function public.character_fields_ok(p jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object' and not exists (
    select 1 from jsonb_each(p) e
     where e.key not in ('backstory', 'desires', 'fears', 'beliefs', 'relationships', 'expertise', 'voice', 'stress_voice', 'writing', 'samples', 'knows', 'misbeliefs', 'conceals', 'pressure')
        or jsonb_typeof(e.value) <> 'string' or length(e.value #>> '{}') > 4000)
$$;

/** SERVICE ROLE ONLY. Records the partner's reply and its proposed interpretations. */
create or replace function public.character_talk_complete(p_run uuid, p_reply text, p_proposals jsonb, p_usage jsonb, p_cost_usd numeric, p_model text)
returns void
language plpgsql security definer set search_path = '' as $$
declare r public.agent_runs; v_entity uuid; v_add jsonb;
begin
  select * into r from public.agent_runs where id = p_run for update;
  if r.id is null or r.task_type <> 'character_talk' or r.status <> 'running' then raise exception 'Run not running.' using errcode = 'PT409'; end if;
  if jsonb_typeof(p_proposals) <> 'array' or jsonb_array_length(p_proposals) > 6 then raise exception 'Too many suggestions.' using errcode = '22023'; end if;
  v_entity := (r.input_payload ->> 'entity_id')::uuid;
  select coalesce(jsonb_agg(jsonb_build_object('id', gen_random_uuid()::text, 'field', x ->> 'field', 'text', left(x ->> 'text', 1000),
                                                'why', left(coalesce(x ->> 'why', ''), 500), 'at', now())), '[]'::jsonb)
    into v_add from jsonb_array_elements(p_proposals) x
   where x ->> 'field' in ('backstory', 'desires', 'fears', 'beliefs', 'relationships', 'expertise', 'voice', 'stress_voice', 'writing', 'samples', 'knows', 'misbeliefs', 'conceals', 'pressure')
     and coalesce(btrim(x ->> 'text'), '') <> '';
  insert into public.character_profiles (entity_id, project_id, proposed) values (v_entity, r.project_id, '[]'::jsonb) on conflict (entity_id) do nothing;
  update public.character_profiles set proposed = (
           select coalesce(jsonb_agg(e), '[]'::jsonb) from (
             select e from jsonb_array_elements(proposed || v_add) e offset greatest(jsonb_array_length(proposed || v_add) - 20, 0)) z),
         updated_at = now()
   where entity_id = v_entity;
  perform public.studio_record_ai_charge(r, p_usage, p_cost_usd);
  update public.agent_runs set status = 'succeeded', completed_at = now(), model_name = left(p_model, 100), token_usage = coalesce(p_usage, '{}'::jsonb),
         output_payload = jsonb_build_object('reply', left(coalesce(p_reply, ''), 4000), 'proposals', v_add)
   where id = p_run;
end $$;

/** Her corrections to how reports are grouped into stories. p_mode: 'merge' puts the chosen
 *  reports in one story, 'split' makes each its own story, 'auto' hands them back to Studio. */
create or replace function public.kb_items_story(p_project uuid, p_items uuid[], p_mode text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; n integer; v_key text;
begin
  v_uid := public.studio_require(p_project, 3, 'organize research');
  if p_items is null or cardinality(p_items) not between 1 and 60 then raise exception 'Choose between 1 and 60 reports.' using errcode = '22023'; end if;
  if (select count(*) from public.knowledge_items where id = any(p_items) and project_id = p_project and archived_at is null)
     <> (select count(distinct x) from unnest(p_items) x) then
    raise exception 'Research not found.' using errcode = 'PT404';
  end if;
  if p_mode = 'merge' then
    if cardinality(p_items) < 2 then raise exception 'Choose at least two reports to put together.' using errcode = '22023'; end if;
    -- Reports already merged with one of these come along, so merging never splits a story.
    select coalesce(min(story_key) filter (where story_key like 'merge:%'), 'merge:' || (select min(x::text) from unnest(p_items) x))
      into v_key from public.knowledge_items where id = any(p_items);
    update public.knowledge_items set story_key = v_key, updated_at = now()
     where project_id = p_project and (id = any(p_items)
        or story_key in (select story_key from public.knowledge_items where id = any(p_items) and story_key like 'merge:%'));
  elsif p_mode = 'split' then
    update public.knowledge_items set story_key = 'solo:' || id::text, updated_at = now() where id = any(p_items) and project_id = p_project;
  elsif p_mode = 'auto' then
    update public.knowledge_items set story_key = null, updated_at = now() where id = any(p_items) and project_id = p_project;
  else
    raise exception 'Unknown choice.' using errcode = '22023';
  end if;
  get diagnostics n = row_count;
  perform public.studio_audit(p_project, v_uid, 'user', 'knowledge.story_grouping', 'project', p_project, jsonb_build_object('mode', p_mode, 'reports', n));
  return n;
end $$;

-- Stress shapes voice: she can set how stressed a character is for ONE scene (never changes
-- their tracked state). Without it, Studio uses the tracked state on the scene's story date.
alter table public.scene_contexts add column if not exists states jsonb not null default '{}'::jsonb
  check (jsonb_typeof(states) = 'object' and length(states::text) <= 4000);

/** Saves a scene's setup (story time, objectives, length, tone, and stress for this scene). */
create or replace function public.scene_context_save(p_project uuid, p_scene_key text, p_data jsonb)
returns integer
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; r public.scene_contexts; v_beat uuid; v_obj jsonb; v_states jsonb;
begin
  v_uid := public.studio_require(p_project, 3, 'set up a scene');
  if p_scene_key !~ '^[bh]:[A-Za-z0-9_-]{1,120}:[0-9]{1,3}$' then raise exception 'Unknown scene.' using errcode = '22023'; end if;
  v_beat := nullif(p_data ->> 'beat_id', '')::uuid;
  if v_beat is not null and not exists (select 1 from public.story_notebook where id = v_beat and project_id = p_project) then
    raise exception 'That outline beat isn''t in this film.' using errcode = '22023';
  end if;
  v_obj := coalesce(p_data -> 'objectives', '{}'::jsonb);
  if jsonb_typeof(v_obj) <> 'object' or exists (select 1 from jsonb_each(v_obj) e where jsonb_typeof(e.value) <> 'string' or length(e.value #>> '{}') > 600
       or not exists (select 1 from public.entities x where x.id::text = e.key and x.project_id = p_project and x.kind = 'character')) then
    raise exception 'Objectives are one short line per character in this film.' using errcode = '22023';
  end if;
  v_states := coalesce(p_data -> 'states', '{}'::jsonb);
  if jsonb_typeof(v_states) <> 'object' or exists (select 1 from jsonb_each(v_states) e
       where jsonb_typeof(e.value) <> 'string' or (e.value #>> '{}') not in ('very_calm', 'calm', 'steady', 'tense', 'very_stressed')
          or not exists (select 1 from public.entities x where x.id::text = e.key and x.project_id = p_project and x.kind = 'character')) then
    raise exception 'Choose a stress level for characters in this film.' using errcode = '22023';
  end if;
  select * into r from public.scene_contexts where project_id = p_project and scene_key = p_scene_key for update;
  if r.scene_key is null then
    insert into public.scene_contexts (project_id, scene_key, beat_id, story_date, story_date_note, objectives, runtime_seconds, tone, states, updated_by)
    values (p_project, p_scene_key, v_beat, nullif(p_data ->> 'story_date', '')::date, public.kb_txt(p_data, 'story_date_note', 300),
            v_obj, nullif(p_data ->> 'runtime_seconds', '')::integer, public.kb_txt(p_data, 'tone', 200), v_states, v_uid);
    return 1;
  end if;
  update public.scene_contexts set
    beat_id = coalesce(v_beat, beat_id),
    story_date = case when p_data ? 'story_date' then nullif(p_data ->> 'story_date', '')::date else story_date end,
    story_date_note = case when p_data ? 'story_date_note' then public.kb_txt(p_data, 'story_date_note', 300) else story_date_note end,
    objectives = case when p_data ? 'objectives' then v_obj else objectives end,
    runtime_seconds = case when p_data ? 'runtime_seconds' then nullif(p_data ->> 'runtime_seconds', '')::integer else runtime_seconds end,
    tone = case when p_data ? 'tone' then public.kb_txt(p_data, 'tone', 200) else tone end,
    states = case when p_data ? 'states' then v_states else states end,
    version = version + 1, updated_by = v_uid, updated_at = now()
  where project_id = p_project and scene_key = p_scene_key;
  return r.version + 1;
end $$;

revoke all on function public.kb_items_story(uuid, uuid[], text) from public, anon;
revoke all on function public.scene_context_save(uuid, text, jsonb) from public, anon;
grant execute on function public.scene_context_save(uuid, text, jsonb) to authenticated, service_role;
grant execute on function public.kb_items_story(uuid, uuid[], text) to authenticated, service_role;
revoke all on function public.kb_feed_ingest(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.kb_feed_ingest(uuid, jsonb, jsonb) to service_role;
revoke all on function public.character_talk_complete(uuid, text, jsonb, jsonb, numeric, text) from public, anon, authenticated;
grant execute on function public.character_talk_complete(uuid, text, jsonb, jsonb, numeric, text) to service_role;
revoke all on function public.character_fields_ok(jsonb) from public, anon;

commit;
