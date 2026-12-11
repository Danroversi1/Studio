-- STUDIO — the Ticker desk: concept, board (add, limits, pause, remove), request (needs a
-- reading, budget, one at a time), server-only completion, edits, approval, access.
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
select tests.put('TK', public.create_project('Ticker film', 'x'));
select tests.ok(public.ticker_settings_save(tests.v('TK'), 'AI Futures', 'One number a day.', 'Plain.', 'Follow for tomorrow''s number.') = 1, 'concept saved');
select tests.ok(public.ticker_settings_save(tests.v('TK'), 'AI Futures Daily', 'One number a day.', 'Plain.', 'Follow.') = 2, 'concept saved again, version 2');
select tests.throws(format($q$select public.ticker_series_add(%L, 'market', 'pypi', 'openai', 'OpenAI downloads', 'count', 'PyPI Stats', null)$q$, tests.v('TK')), '22023', 'a market must come from a market source');
select tests.throws(format($q$select public.ticker_series_add(%L, 'signal', 'rss', 'x', 'Some feed', 'count', 'RSS', null)$q$, tests.v('TK')), '22023', 'unknown sources are refused');
select tests.put('s1', public.ticker_series_add(tests.v('TK'), 'market', 'polymarket', 'will-x-happen', 'Will X happen?', '%', 'Polymarket', 'https://polymarket.com/event/x'));
select tests.throws(format($q$select public.ticker_series_add(%L, 'market', 'polymarket', 'will-x-happen', 'Will X happen?', '%%', 'Polymarket', null)$q$, tests.v('TK')), 'PT409', 'the same number twice is refused');
select tests.put('k1', public.ticker_series_add(tests.v('TK'), 'market', 'kalshi', 'KXELONMARS-99', 'Will Elon Musk visit Mars before Aug 1, 2099?', '%', 'Kalshi', 'https://kalshi.com/markets/kxelonmars'));
select tests.throws(format($q$select public.ticker_series_add(%L, 'signal', 'kalshi', 'KXOTHER-1', 'Kalshi as a signal', 'count', 'Kalshi', null)$q$, tests.v('TK')), '22023', 'a Kalshi number is a market');
select public.ticker_series_set(tests.v('TK'), tests.v('k1')::uuid, 'remove');
select tests.put('s2', public.ticker_series_add(tests.v('TK'), 'signal', 'pypi', 'anthropic', 'anthropic downloads', 'count', 'PyPI Stats', 'https://pypistats.org/packages/anthropic'));
select tests.throws(format($q$insert into public.ticker_series (project_id, kind, adapter, ref, label, unit, source_name, created_by) values (%L, 'signal', 'npm', 'x', 'xx', 'count', 'npm', %L)$q$, tests.v('TK'), tests.v('dir')), '42501', 'no direct writes to the board');
select tests.throws(format($q$insert into public.ticker_points (series_id, project_id, day, value) values (%L, %L, current_date, 1)$q$, tests.v('s1'), tests.v('TK')), '42501', 'people can''t write readings');
select tests.throws(format($q$select public.ticker_request(%L, %L, current_date)$q$, tests.v('TK'), tests.v('s1')), '22023', 'no post without a reading');

:as_service
insert into public.ticker_points (series_id, project_id, day, value) values (tests.v('s1'), tests.v('TK'), current_date, 71), (tests.v('s1'), tests.v('TK'), current_date - 7, 62);

:as_dir
select tests.ok((select count(*) from public.ticker_points where series_id = tests.v('s1')) = 2, 'members read the readings');
select tests.put('r1', public.ticker_request(tests.v('TK'), tests.v('s1'), current_date));
select tests.throws(format($q$select public.ticker_request(%L, %L, current_date)$q$, tests.v('TK'), tests.v('s1')), 'PT409', 'one post at a time per number');
select tests.throws(format($q$select public.ticker_complete(%L, '{}', '[]', '[]', '{}', '{}', 0, 'm')$q$, tests.v('r1')), '42501', 'only the server completes a post');

:as_service
select tests.put('p1', public.ticker_complete(tests.v('r1'), '{"value":71}',
  '[{"role":"number","text":"71%"},{"role":"context","text":"c"},{"role":"meaning","text":"m"},{"role":"follow","text":"f"}]',
  '[{"id":"voice","ok":false,"block":true,"message":"first person"}]', '{"caption":"x"}', '{"input_tokens":10,"output_tokens":20}', 0.0012, 'claude-haiku-5-5'));
select tests.ok((select status = 'draft' and series_id = tests.v('s1') and day = current_date and jsonb_array_length(slides) = 4 from public.ticker_posts where id = tests.v('p1')), 'draft saved for the number and day');
select tests.ok((select status = 'succeeded' and task_type = 'ticker' from public.agent_runs where id = tests.v('r1')), 'run succeeded');
select tests.ok((select amount = 0.0012 from public.resource_transactions where agent_run_id = tests.v('r1')), 'cost recorded');

:as_dir
select tests.throws(format($q$select public.ticker_decide(%L, %L, 'approved')$q$, tests.v('TK'), tests.v('p1')), '22023', 'a failing block check stops approval');
select tests.throws(format($q$select public.ticker_edit(%L, %L, '[{"role":"number","text":"a"}]', '[]', 'c', 9)$q$, tests.v('TK'), tests.v('p1')), 'PT409', 'a stale edit is refused');
select tests.ok(public.ticker_edit(tests.v('TK'), tests.v('p1'), '[{"role":"number","text":"71%"},{"role":"context","text":"c"},{"role":"meaning","text":"m2"},{"role":"follow","text":"f"}]',
  '[{"id":"voice","ok":true,"block":true,"message":"ok"}]', 'New caption', 1) = 2, 'edit saved, version 2');
select tests.ok((select notes ->> 'caption' = 'New caption' from public.ticker_posts where id = tests.v('p1')), 'caption saved with the edit');
select public.ticker_decide(tests.v('TK'), tests.v('p1'), 'approved');
select tests.ok((select status = 'approved' and decided_by is not null from public.ticker_posts where id = tests.v('p1')), 'approved once checks pass');
select public.ticker_edit(tests.v('TK'), tests.v('p1'), '[{"role":"number","text":"71%"}]', '[]', 'c', 2);
select tests.ok((select status = 'draft' from public.ticker_posts where id = tests.v('p1')), 'editing an approved post returns it to draft');
select public.ticker_series_set(tests.v('TK'), tests.v('s2'), 'pause');
select tests.ok((select paused from public.ticker_series where id = tests.v('s2')), 'paused');
select public.ticker_series_set(tests.v('TK'), tests.v('s2'), 'remove');
select tests.ok((select archived_at is not null from public.ticker_series where id = tests.v('s2')), 'removed (archived)');
select tests.throws(format($q$select public.ticker_series_set(%L, %L, 'resume')$q$, tests.v('TK'), tests.v('s2')), 'PT404', 'a removed number can''t be changed');
select tests.put('s3', public.ticker_series_add(tests.v('TK'), 'signal', 'pypi', 'anthropic', 'anthropic downloads', 'count', 'PyPI Stats', null));
select tests.ok(tests.v('s3') is not null, 'a removed number can be added again');
select public.ticker_refresh_check(tests.v('TK'));
:as_service
update public.ticker_series set last_attempt_at = now() where id = tests.v('s1');
:as_dir
select tests.throws(format($q$select public.ticker_refresh_check(%L)$q$, tests.v('TK')), 'PT409', 'a refresh at most once a minute');

-- The look from one treatment slide, and the Knowledge Base as a tone reference.
select tests.put('tk_story', public.create_entity(tests.v('TK'), 'character', 'Ticker anchor', '{"summary":"x"}'));
select tests.throws(format($q$select public.ticker_look_set(%L, '{"file_id":"DECKDECKDECK123","slide":3,"slide_id":"p7","palette":[{"hex":"#101010"},{"hex":"#fafafa"}]}')$q$, tests.v('TK')), '22023', 'a slide look needs the deck linked to the film');
select public.add_reference(tests.v('tk_story'), 'https://docs.google.com/presentation/d/DECKDECKDECK123/edit', 'Director treatment', 'Director (own work)', 'Director treatment', 'permission_granted');
select public.ticker_look_set(tests.v('TK'), '{"file_id":"DECKDECKDECK123","slide":3,"slide_id":"p7","palette":[{"hex":"#101010","label":"background"},{"hex":"#FAFAFA"}],"extra":"dropped"}');
select tests.ok((select look = '{"file_id":"DECKDECKDECK123","slide":3,"slide_id":"p7","palette":[{"hex":"#101010","label":"background"},{"hex":"#fafafa"}]}'::jsonb
  and name = 'AI Futures Daily' from public.ticker_settings where project_id = tests.v('TK')), 'slide look saved (cleaned), concept untouched');
select tests.throws(format($q$select public.ticker_look_set(%L, '{"file_id":"DECKDECKDECK123","slide":0,"palette":[{"hex":"#101010"},{"hex":"#fafafa"}]}')$q$, tests.v('TK')), '22023', 'slide numbers start at 1');
select tests.throws(format($q$select public.ticker_look_set(%L, '{"file_id":"DECKDECKDECK123","slide":2,"palette":[{"hex":"#101010"}]}')$q$, tests.v('TK')), '22023', 'a look needs two colors');
select tests.throws(format($q$select public.ticker_look_set(%L, '{"file_id":"DECKDECKDECK123","slide":2,"palette":[{"hex":"red"},{"hex":"#fafafa"}]}')$q$, tests.v('TK')), '22023', 'colors must be hex');
select tests.throws(format($q$select public.ticker_look_set(%L, '{"file_id":"DECKDECKDECK123","slide":2,"palette":"x"}')$q$, tests.v('TK')), '22023', 'a palette must be a list');
select tests.throws(format($q$update public.ticker_settings set look = null where project_id = %L$q$, tests.v('TK')), '42501', 'no direct writes to the look');
select public.ticker_kb_voice_set(tests.v('TK'), true);
-- A film's own market categories for the topic menu.
select public.ticker_topic_set(tests.v('TK'), '  Robotics ', true);
select public.ticker_topic_set(tests.v('TK'), 'Space  travel', true);
select public.ticker_topic_set(tests.v('TK'), 'robotics', true);
select tests.ok((select topics = array['Space travel', 'robotics'] from public.ticker_settings where project_id = tests.v('TK')), 'categories are tidied and never repeated');
select tests.throws(format($q$select public.ticker_topic_set(%L, 'x', true)$q$, tests.v('TK')), '22023', 'a category needs at least two characters');
select tests.throws(format($q$select public.ticker_topic_set(%L, '<b>hi</b>', true)$q$, tests.v('TK')), '22023', 'a category is plain words');
select public.ticker_topic_set(tests.v('TK'), 'ROBOTICS', false);
select tests.ok((select topics = array['Space travel'] from public.ticker_settings where project_id = tests.v('TK')), 'a category can be removed');
select tests.ok((select kb_voice and look is not null from public.ticker_settings where project_id = tests.v('TK')), 'Knowledge Base tone on, look kept');
select public.ticker_settings_save(tests.v('TK'), 'AI Futures Daily', 'One number a day.', 'Plain.', 'Follow.');
select tests.ok((select kb_voice and look ->> 'slide' = '3' from public.ticker_settings where project_id = tests.v('TK')), 'saving the concept keeps the look and the tone switch');
select public.ticker_look_set(tests.v('TK'), null);
select tests.ok((select look is null and kb_voice from public.ticker_settings where project_id = tests.v('TK')), 'slide look cleared');
select tests.put('TK2', public.create_project('Ticker film 2', 'x'));
select public.ticker_kb_voice_set(tests.v('TK2'), true);
select tests.ok((select kb_voice and name = '' from public.ticker_settings where project_id = tests.v('TK2')), 'the tone switch works before a concept is saved');

-- Regenerating one slide from feedback: a new version of the same post, saved by the server only.
select tests.put('r2', public.ticker_request(tests.v('TK'), tests.v('s1'), current_date));
select tests.throws(format($q$select public.ticker_revise_complete(%L, %L, 1, '[]', '[]', '{}', '{}', 0, 'm')$q$, tests.v('r2'), tests.v('p1')), '42501', 'only the server saves a regenerated slide');
:as_service
select tests.throws(format($q$select public.ticker_revise_complete(%L, %L, 99, '[{"role":"number","text":"71%%"}]', '[]', '{}', '{}', 0, 'm')$q$, tests.v('r2'), tests.v('p1')), 'PT409', 'a stale regeneration is refused');
update public.ticker_posts set status = 'approved' where id = tests.v('p1');
select tests.ok((select public.ticker_revise_complete(tests.v('r2'), tests.v('p1'), p.version,
  '[{"role":"number","text":"71%"},{"role":"context","text":"c"},{"role":"meaning","text":"rewritten"},{"role":"follow","text":"f"}]',
  '[{"id":"voice","ok":true,"block":true,"message":"ok"}]', '{"why":["shorter"],"feedback":[{"slide":3,"text":"shorter","at":"2026-12-09T00:00:00Z"}]}',
  '{"input_tokens":10,"output_tokens":20}', 0.0009, 'claude-haiku-5-5') = p.version + 1 from public.ticker_posts p where p.id = tests.v('p1')), 'regenerated slide saved as the next version');
select tests.ok((select status = 'draft' and slides -> 2 ->> 'text' = 'rewritten' and notes ->> 'caption' is not null and notes -> 'feedback' -> 0 ->> 'text' = 'shorter'
  from public.ticker_posts where id = tests.v('p1')), 'the post goes back to draft, keeps its caption and records the feedback');
select tests.ok((select status = 'succeeded' from public.agent_runs where id = tests.v('r2')) and (select amount = 0.0009 from public.resource_transactions where agent_run_id = tests.v('r2')), 'regeneration run succeeded and its cost is recorded');
select tests.throws(format($q$select public.ticker_revise_complete(%L, %L, 1, '[]', '[]', '{}', '{}', 0, 'm')$q$, tests.v('r2'), tests.v('p1')), 'PT409', 'a finished run can''t save twice');
:as_dir

-- Posting to Instagram: an approved post, once, by someone who can edit; images held only while it is sent.
select tests.throws(format($q$select public.ticker_publish_begin(%L, %L)$q$, tests.v('TK'), tests.v('p1')), '22023', 'no posting before an account is linked');
:as_owner
select tests.throws(format($q$update public.ticker_settings set instagram = '{"account_id":"abc"}' where project_id = %L$q$, tests.v('TK')), '23514', 'an account id is digits');
update public.ticker_settings set instagram = '{"account_id":"17841400000000000","username":"feed"}' where project_id = tests.v('TK');
update public.ticker_posts set status = 'draft' where id = tests.v('p1');
:as_dir
select tests.throws(format($q$select public.ticker_publish_begin(%L, %L)$q$, tests.v('TK'), tests.v('p1')), '22023', 'a draft can''t be posted');
select public.ticker_decide(tests.v('TK'), tests.v('p1'), 'approved');
select tests.put('u1', public.ticker_publish_begin(tests.v('TK'), tests.v('p1')));
select tests.throws(format($q$select token from public.ticker_publishes where id = %L$q$, tests.v('u1')), '42501', 'people can''t read the images'' secret address');
select tests.ok((select status = 'uploading' and account_id = '17841400000000000' and caption <> '' from public.ticker_publishes where id = tests.v('u1')), 'a publish starts by uploading, with the post''s caption');
select tests.throws(format($q$select public.ticker_publish_image(%L, %L, 0, %L)$q$, tests.v('TK'), tests.v('u1'), encode(decode(repeat('00', 1200), 'hex'), 'base64')), '22023', 'only JPEGs are taken');
select tests.throws(format($q$select public.ticker_publish_image(%L, %L, 4, %L)$q$, tests.v('TK'), tests.v('u1'), encode(decode('ffd8ff' || repeat('00', 1200), 'hex'), 'base64')), '22023', 'four slides, no more');
select tests.throws(format($q$select public.ticker_publish_start(%L, %L)$q$, tests.v('TK'), tests.v('u1')), '22023', 'not sent until all four images are in');
select public.ticker_publish_image(tests.v('TK'), tests.v('u1'), i, encode(decode('ffd8ff' || repeat('00', 1200), 'hex'), 'base64')) from generate_series(0, 3) i;
select tests.throws(format($q$select count(*) from public.ticker_publish_images where publish_id = %L$q$, tests.v('u1')), '42501', 'people can''t read the held images');
select tests.throws(format($q$select public.ticker_publish_finish(%L, 'posted', 'm', 'https://www.instagram.com/p/x/', null)$q$, tests.v('u1')), '42501', 'only the server records the result');
-- A second begin replaces an upload that never finished (nothing left Studio).
select tests.put('u2', public.ticker_publish_begin(tests.v('TK'), tests.v('p1')));
select tests.ok((select status = 'failed' from public.ticker_publishes where id = tests.v('u1')), 'an unfinished upload is set aside by the next try');
select public.ticker_publish_image(tests.v('TK'), tests.v('u2'), i, encode(decode('ffd8ff' || repeat('00', 1200), 'hex'), 'base64')) from generate_series(0, 3) i;
select public.ticker_publish_start(tests.v('TK'), tests.v('u2'));
select tests.throws(format($q$select public.ticker_publish_begin(%L, %L)$q$, tests.v('TK'), tests.v('p1')), 'PT409', 'not twice at once');
select tests.throws(format($q$select public.ticker_publish_image(%L, %L, 0, %L)$q$, tests.v('TK'), tests.v('u2'), encode(decode('ffd8ff' || repeat('00', 1200), 'hex'), 'base64')), 'PT409', 'no new images once it is being sent');
:as_service
select tests.ok((select count(*) from public.ticker_publish_images where publish_id = tests.v('u1')) = 0 and (select count(*) from public.ticker_publish_images where publish_id = tests.v('u2')) = 4, 'the set-aside try''s images are gone; the live one holds four');
select public.ticker_publish_finish(tests.v('u2'), 'unsure', null, null, 'No answer.');
select tests.throws(format($q$select public.ticker_publish_finish(%L, 'posted', 'm', null, null)$q$, tests.v('u2')), 'PT409', 'a finished publish can''t be finished again');
:as_dir
select tests.throws(format($q$select public.ticker_publish_begin(%L, %L)$q$, tests.v('TK'), tests.v('p1')), 'PT409', 'after an unanswered publish, posting again needs a deliberate yes');
select tests.put('u3', public.ticker_publish_begin(tests.v('TK'), tests.v('p1'), true));
select public.ticker_publish_image(tests.v('TK'), tests.v('u3'), i, encode(decode('ffd8ff' || repeat('00', 1200), 'hex'), 'base64')) from generate_series(0, 3) i;
select public.ticker_publish_start(tests.v('TK'), tests.v('u3'));
:as_service
select public.ticker_publish_finish(tests.v('u3'), 'posted', '1789', 'https://www.instagram.com/p/abc/', null);
select tests.ok((select status = 'posted' and posted_at is not null and permalink = 'https://www.instagram.com/p/abc/' from public.ticker_publishes where id = tests.v('u3'))
  and (select count(*) from public.ticker_publish_images) = 0, 'posted, with its link, and the images dropped');
:as_dir
select tests.throws(format($q$select public.ticker_publish_begin(%L, %L, true)$q$, tests.v('TK'), tests.v('p1')), 'PT409', 'a post goes to Instagram once');
select tests.ok((select count(*) from public.ticker_publishes where post_id = tests.v('p1')) = 3, 'people on the film see the attempts');
-- Deleting: only a set-aside post, and never one that reached Instagram.
select tests.throws(format($q$select public.ticker_post_delete(%L, %L)$q$, tests.v('TK'), tests.v('p1')), '22023', 'an approved post can''t be deleted');
select public.ticker_decide(tests.v('TK'), tests.v('p1'), 'rejected');
select tests.throws(format($q$select public.ticker_post_delete(%L, %L)$q$, tests.v('TK'), tests.v('p1')), '22023', 'a post that went to Instagram keeps its record');
select public.ticker_decide(tests.v('TK'), tests.v('p1'), 'approved');

:as_owner
insert into public.ticker_posts (id, project_id, series_id, day, reading, slides, status, created_by)
select gen_random_uuid(), project_id, series_id, day, reading, slides, 'rejected', created_by from public.ticker_posts where id = tests.v('p1');
:as_dir
select tests.put('pd', (select id from public.ticker_posts where project_id = tests.v('TK') and status = 'rejected' limit 1));
select public.ticker_post_delete(tests.v('TK'), tests.v('pd'));
select tests.ok(not exists (select 1 from public.ticker_posts where id = tests.v('pd')), 'a set-aside post is deleted');
-- A number off the board: its drafted post can still be rewritten; a number with no post can't get one.
select public.ticker_series_set(tests.v('TK'), tests.v('s1'), 'remove');
select tests.ok(public.ticker_request(tests.v('TK'), tests.v('s1'), current_date) is not null, 'a post from a removed number can still be rewritten');
select tests.throws(format($q$select public.ticker_request(%L, %L, current_date)$q$, tests.v('TK'), tests.v('s2')), 'PT404', 'a removed number with no post gets none');

:as_outsider
select tests.throws(format($q$select public.ticker_look_set(%L, null)$q$, tests.v('TK')), 'PT404', 'outsiders can''t change the look');
select tests.throws(format($q$select public.ticker_kb_voice_set(%L, false)$q$, tests.v('TK')), 'PT404', 'outsiders can''t change the tone switch');
select tests.throws(format($q$select public.ticker_topic_set(%L, 'Robotics', true)$q$, tests.v('TK')), 'PT404', 'outsiders can''t add categories');
select tests.ok((select count(*) from public.ticker_series where project_id = tests.v('TK')) = 0 and (select count(*) from public.ticker_posts where project_id = tests.v('TK')) = 0
  and (select count(*) from public.ticker_points where project_id = tests.v('TK')) = 0 and (select count(*) from public.ticker_settings where project_id = tests.v('TK')) = 0, 'outsiders see nothing');
select tests.throws(format($q$select public.ticker_series_add(%L, 'signal', 'npm', 'openai', 'openai downloads', 'count', 'npm', null)$q$, tests.v('TK')), 'PT404', 'outsiders can''t add numbers');
select tests.throws(format($q$select public.ticker_request(%L, %L, current_date)$q$, tests.v('TK'), tests.v('s1')), 'PT404', 'outsiders can''t request posts');
select tests.throws(format($q$select public.ticker_decide(%L, %L, 'approved')$q$, tests.v('TK'), tests.v('p1')), 'PT404', 'outsiders can''t approve');
select tests.throws(format($q$select public.ticker_settings_save(%L, 'x', 'x', 'x', 'x')$q$, tests.v('TK')), 'PT404', 'outsiders can''t change the concept');
select tests.throws(format($q$select public.ticker_publish_begin(%L, %L)$q$, tests.v('TK'), tests.v('p1')), 'PT404', 'outsiders can''t post to Instagram');
select tests.ok((select count(*) from public.ticker_publishes) = 0, 'outsiders see no publishes');
select tests.throws(format($q$select public.ticker_post_delete(%L, %L)$q$, tests.v('TK'), tests.v('p1')), 'PT404', 'outsiders can''t delete posts');

:as_owner
select n, label from tests.results where not passed order by n;
select count(*) filter (where passed) as passed, count(*) filter (where not passed) as failed from tests.results;
do $$ begin if exists (select 1 from tests.results where not passed) then raise exception 'Ticker test suite FAILED'; end if; end $$;
