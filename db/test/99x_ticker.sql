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

:as_outsider
select tests.ok((select count(*) from public.ticker_series where project_id = tests.v('TK')) = 0 and (select count(*) from public.ticker_posts where project_id = tests.v('TK')) = 0
  and (select count(*) from public.ticker_points where project_id = tests.v('TK')) = 0 and (select count(*) from public.ticker_settings where project_id = tests.v('TK')) = 0, 'outsiders see nothing');
select tests.throws(format($q$select public.ticker_series_add(%L, 'signal', 'npm', 'openai', 'openai downloads', 'count', 'npm', null)$q$, tests.v('TK')), 'PT404', 'outsiders can''t add numbers');
select tests.throws(format($q$select public.ticker_request(%L, %L, current_date)$q$, tests.v('TK'), tests.v('s1')), 'PT404', 'outsiders can''t request posts');
select tests.throws(format($q$select public.ticker_decide(%L, %L, 'approved')$q$, tests.v('TK'), tests.v('p1')), 'PT404', 'outsiders can''t approve');
select tests.throws(format($q$select public.ticker_settings_save(%L, 'x', 'x', 'x', 'x')$q$, tests.v('TK')), 'PT404', 'outsiders can''t change the concept');

:as_dir
-- The ticker draws on the film like a character: Knowledge Base collections and the treatment
select tests.put('kc', public.kb_collection_save(tests.v('TK'), null, 'House style', 'Essays to echo'));
select tests.throws(format($q$select public.ticker_knowledge_save(%L, %L, 'profession', null)$q$, tests.v('TK'), tests.v('kc')), '22023', 'unknown purposes are refused');
select tests.put('kl', public.ticker_knowledge_save(tests.v('TK'), tests.v('kc'), 'voice', 'Echo the rhythm'));
select tests.ok(public.ticker_knowledge_save(tests.v('TK'), tests.v('kc'), 'viewpoint', null) = tests.v('kl'), 'linking again changes the purpose, not the link');
select tests.ok((select purpose = 'viewpoint' and note is null from public.ticker_knowledge where id = tests.v('kl')), 'purpose and note updated');
select tests.throws(format($q$select public.ticker_knowledge_save(%L, %L, 'voice', null)$q$, tests.v('TK'), tests.v('TK')), 'PT404', 'only this film''s collections');
select tests.throws(format($q$insert into public.ticker_knowledge (project_id, collection_id, purpose, created_by) values (%L, %L, 'voice', %L)$q$, tests.v('TK'), tests.v('kc'), tests.v('dir')), '42501', 'no direct writes to the links');
select tests.put('tr', public.add_reference((select id from public.entities where project_id = tests.v('TK') and kind = 'story' limit 1), 'https://docs.google.com/document/d/abc123/edit', 'Director treatment', 'The director', 'Her treatment', 'permission_granted'));
select tests.throws(format($q$select public.ticker_treatment_save(%L, %L, 'T', 'too short')$q$, tests.v('TK'), tests.v('tr')), '22023', 'a treatment needs text');
select tests.throws(format($q$select public.ticker_treatment_save(%L, %L, 'T', %L)$q$, tests.v('TK'), tests.v('TK'), repeat('word ', 20)), 'PT404', 'the treatment must be on this film');
select public.ticker_treatment_save(tests.v('TK'), tests.v('tr'), 'Director treatment', repeat('A feed about who decides. ', 10));
select tests.ok((select treatment_ref = tests.v('tr') and treatment_title = 'Director treatment' and treatment_read_at is not null and name = 'AI Futures Daily' from public.ticker_settings where project_id = tests.v('TK')), 'treatment text kept; the concept is untouched');
select public.ticker_settings_save(tests.v('TK'), 'PolyFutures', 'p', 'v', 'f');
select tests.ok((select treatment_text is not null and name = 'PolyFutures' from public.ticker_settings where project_id = tests.v('TK')), 'saving the concept keeps the treatment');
select public.ticker_treatment_save(tests.v('TK'), null, null, null);
select tests.ok((select treatment_text is null and treatment_ref is null from public.ticker_settings where project_id = tests.v('TK')), 'treatment unlinked');

:as_outsider
select tests.ok((select count(*) from public.ticker_knowledge where project_id = tests.v('TK')) = 0, 'outsiders see no links');
select tests.throws(format($q$select public.ticker_knowledge_save(%L, %L, 'voice', null)$q$, tests.v('TK'), tests.v('kc')), 'PT404', 'outsiders can''t link collections');
select tests.throws(format($q$select public.ticker_treatment_save(%L, %L, 'T', %L)$q$, tests.v('TK'), tests.v('tr'), repeat('word ', 20)), 'PT404', 'outsiders can''t link a treatment');

:as_dir
select public.ticker_knowledge_remove(tests.v('TK'), tests.v('kl'));
select tests.ok((select archived_at is not null from public.ticker_knowledge where id = tests.v('kl')), 'link removed');
select tests.throws(format($q$select public.ticker_knowledge_remove(%L, %L)$q$, tests.v('TK'), tests.v('kl')), 'PT404', 'a removed link can''t be removed again');

:as_owner
select n, label from tests.results where not passed order by n;
select count(*) filter (where passed) as passed, count(*) filter (where not passed) as failed from tests.results;
do $$ begin if exists (select 1 from tests.results where not passed) then raise exception 'Ticker test suite FAILED'; end if; end $$;
