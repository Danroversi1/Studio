-- STUDIO — Outlets on World items, her story-grouping corrections, writing-voice fields.
\set ON_ERROR_STOP 1
\pset footer off
set client_min_messages = warning;
\set as_dir      'reset role; select tests.claims(''dir'');      set role authenticated;'
\set as_outsider 'reset role; select tests.claims(''outsider''); set role authenticated;'
\set as_service  'reset role; select set_config(''request.jwt.claims'', '''', false); set role service_role;'
\set as_owner    'reset role;'

:as_owner
delete from tests.results;
:as_dir
select tests.put('P', public.create_project('Posts film', 'x'));
select tests.put('pa', public.create_entity(tests.v('P'), 'character', 'Ada', '{"summary":"x"}'));
select public.kb_world_watch_add(tests.v('P'), 'encryption', jsonb_build_array(
  jsonb_build_object('adapter', 'rss', 'feed_url', 'https://news.google.com/rss/search?q=encryption', 'title', 'News: encryption')));
select tests.put('src', (select id from public.knowledge_sources where project_id = tests.v('P') and watch_query = 'encryption'));

-- Outlets -----------------------------------------------------------------------------------
:as_service
select public.kb_feed_ingest(tests.v('src'), jsonb_build_array(
  jsonb_build_object('key', 'k1', 'title', 'Lab cracks cipher - Wire One', 'url', 'https://news.example/1', 'published_at', '2026-12-01T09:00:00Z', 'outlet', 'Wire One'),
  jsonb_build_object('key', 'k2', 'title', 'Cipher cracked by lab - Paper Two', 'url', 'https://news.example/2', 'published_at', '2026-12-01T12:00:00Z', 'outlet', '  Paper Two  '),
  jsonb_build_object('key', 'k3', 'title', 'No outlet named', 'url', 'https://news.example/3'),
  jsonb_build_object('key', 'k4', 'title', 'Bike lanes approved - Local Gazette', 'url', 'https://news.example/4', 'outlet', 'Local Gazette')), '{}');
:as_dir
select tests.ok((select outlet from public.knowledge_items where source_id = tests.v('src') and dedupe_key = 'k1') = 'Wire One', 'a report keeps its outlet');
select tests.ok((select outlet from public.knowledge_items where source_id = tests.v('src') and dedupe_key = 'k2') = 'Paper Two', 'outlet is trimmed');
select tests.ok((select outlet from public.knowledge_items where source_id = tests.v('src') and dedupe_key = 'k3') is null, 'no outlet stays unknown');
select tests.ok((select published_at from public.knowledge_items where source_id = tests.v('src') and dedupe_key = 'k1') = timestamptz '2026-12-01 09:00+00', 'publish time kept');
:as_service
select public.kb_feed_ingest(tests.v('src'), jsonb_build_array(
  jsonb_build_object('key', 'k1', 'title', 'Lab cracks cipher - Wire One', 'url', 'https://news.example/1', 'published_at', '2026-12-01T09:00:00Z', 'outlet', 'Wire One International')), '{}');
:as_dir
select tests.ok((select outlet = 'Wire One International' and version = 1 from public.knowledge_items where source_id = tests.v('src') and dedupe_key = 'k1'),
  'a corrected outlet name is stored without making a new version of the report');

-- Her grouping corrections ------------------------------------------------------------------------
select tests.put('i1', (select id from public.knowledge_items where source_id = tests.v('src') and dedupe_key = 'k1'));
select tests.put('i2', (select id from public.knowledge_items where source_id = tests.v('src') and dedupe_key = 'k2'));
select tests.put('i3', (select id from public.knowledge_items where source_id = tests.v('src') and dedupe_key = 'k3'));
select tests.put('i4', (select id from public.knowledge_items where source_id = tests.v('src') and dedupe_key = 'k4'));
select tests.ok(public.kb_items_story(tests.v('P'), array[tests.v('i1'), tests.v('i2')], 'merge') = 2, 'two reports put together');
select tests.ok((select count(distinct story_key) = 1 and min(story_key) like 'merge:%' from public.knowledge_items where id in (tests.v('i1'), tests.v('i2'))), 'they share one story key');
select tests.ok(public.kb_items_story(tests.v('P'), array[tests.v('i2'), tests.v('i3')], 'merge') = 3, 'merging into a merged story moves all three');
select tests.ok((select count(story_key) = 3 and count(distinct story_key) = 1 from public.knowledge_items where id in (tests.v('i1'), tests.v('i2'), tests.v('i3'))),
  'merging into a merged story keeps everyone together');
select tests.ok(public.kb_items_story(tests.v('P'), array[tests.v('i3')], 'split') = 1, 'one report split off');
select tests.ok((select story_key from public.knowledge_items where id = tests.v('i3')) = 'solo:' || tests.v('i3')::text, 'a report split off stands alone');
select tests.ok((select count(story_key) = 2 and count(distinct story_key) = 1 from public.knowledge_items where id in (tests.v('i1'), tests.v('i2'))), 'the others stay together');
select tests.ok((select story_key from public.knowledge_items where id = tests.v('i4')) is null, 'unrelated reports untouched');
select tests.ok(public.kb_items_story(tests.v('P'), array[tests.v('i1'), tests.v('i2'), tests.v('i3')], 'auto') = 3, 'three reports handed back');
select tests.ok(not exists (select 1 from public.knowledge_items where source_id = tests.v('src') and story_key is not null), 'handing back clears her corrections');
select tests.throws(format($q$select public.kb_items_story(%L, array[%L]::uuid[], 'merge')$q$, tests.v('P'), tests.v('i1')), '22023', 'merging needs two reports');
select tests.throws(format($q$select public.kb_items_story(%L, array[%L]::uuid[], 'shuffle')$q$, tests.v('P'), tests.v('i1')), '22023', 'unknown choice refused');
select tests.throws(format($q$select public.kb_items_story(%L, array[gen_random_uuid()], 'split')$q$, tests.v('P')), 'PT404', 'reports from elsewhere are refused');
select tests.throws(format($q$update public.knowledge_items set story_key = 'solo:x' where id = %L$q$, tests.v('i1')), '42501', 'no direct writes');
:as_outsider
select tests.throws(format($q$select public.kb_items_story(%L, array[%L]::uuid[], 'split')$q$, tests.v('P'), tests.v('i1')), 'PT404', 'outsiders can''t regroup');
select tests.ok(not exists (select 1 from public.knowledge_items where id = tests.v('i1')), 'outsiders see no reports');
:as_dir
select tests.throws(format($q$select public.kb_feed_ingest(%L, '[]', '{}')$q$, tests.v('src')), '42501', 'only the server stores feed items');

-- Backfill rule (same expression as the migration) -----------------------------------------------
select tests.ok(btrim(substring('Rates hold - what next? - Financial Post' from '\s[-–—]\s([^-–—]{2,60})$')) = 'Financial Post', 'outlet read from the title ending');
select tests.ok(substring('No ending here' from '\s[-–—]\s([^-–—]{2,60})$') is null, 'no ending, no outlet');

-- Writing voice ---------------------------------------------------------------------------------
select tests.ok(public.character_profile_save(tests.v('P'), tests.v('pa'), 0,
  '{"voice":"short sentences","writing":"dry, first person, signs off with a question","samples":"Nobody asked the machines.\nI did."}') = 1, 'writing voice and sample lines save');
select tests.ok((select confirmed ->> 'writing' from public.character_profiles where entity_id = tests.v('pa')) like 'dry,%', 'writing voice stored');
select tests.ok(public.character_profile_save(tests.v('P'), tests.v('pa'), 1,
  '{"voice":"short sentences","stress_voice":"stops using contractions"}') = 2, 'how their voice changes with stress saves');
select tests.throws(format($q$select public.character_profile_save(%L, %L, 2, '{"handle":"@ada"}')$q$, tests.v('P'), tests.v('pa')), '22023', 'unknown fields still refused');


-- Stress for one scene --------------------------------------------------------------------------
select tests.ok(public.scene_context_save(tests.v('P'), 'h:scene-one:1', jsonb_build_object('story_date', '2026-12-01',
  'states', jsonb_build_object(tests.v('pa')::text, 'tense'))) = 1, 'a scene can set how stressed a character is');
select tests.ok((select states ->> tests.v('pa')::text from public.scene_contexts where project_id = tests.v('P') and scene_key = 'h:scene-one:1') = 'tense', 'stored for that scene');
select tests.ok(public.scene_context_save(tests.v('P'), 'h:scene-one:1', '{"tone":"quiet"}') = 2, 'saving something else');
select tests.ok((select states ->> tests.v('pa')::text from public.scene_contexts where project_id = tests.v('P') and scene_key = 'h:scene-one:1') = 'tense', 'keeps the scene''s stress choice');
select tests.ok(public.scene_context_save(tests.v('P'), 'h:scene-one:1', '{"states":{}}') = 3, 'clearing it');
select tests.ok((select states from public.scene_contexts where project_id = tests.v('P') and scene_key = 'h:scene-one:1') = '{}'::jsonb, 'goes back to the tracked state');
select tests.throws(format($q$select public.scene_context_save(%L, 'h:scene-one:1', jsonb_build_object('states', jsonb_build_object(%L, 'furious')))$q$, tests.v('P'), tests.v('pa')), '22023', 'only the five levels');
select tests.throws(format($q$select public.scene_context_save(%L, 'h:scene-one:1', jsonb_build_object('states', jsonb_build_object(gen_random_uuid()::text, 'calm')))$q$, tests.v('P')), '22023', 'only characters in this film');
select tests.ok(not exists (select 1 from public.sim_state_changes where project_id = tests.v('P')), 'a scene choice never changes the tracked state');
:as_owner
select n, label, detail from tests.results where not passed order by n;
select count(*) filter (where passed) as passed, count(*) filter (where not passed) as failed from tests.results;
do $$ begin if exists (select 1 from tests.results where not passed) then raise exception 'Carousel prep test suite FAILED'; end if; end $$;
