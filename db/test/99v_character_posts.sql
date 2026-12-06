-- STUDIO — character posts (carousels): request (budget, access), server-only completion,
-- edits with version check, approval blocked by failing checks, access.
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
select tests.put('PA', public.create_project('Posts film', 'x'));
select tests.put('pj', public.create_entity(tests.v('PA'), 'character', 'Jo', '{"summary":"x"}'));
select tests.throws(format($q$select public.post_request(%L, %L, '{"key":"k","headline":"h","sources":[]}')$q$, tests.v('PA'), tests.v('pj')), '22023', 'a story needs a report');
select tests.put('pr', public.post_request(tests.v('PA'), tests.v('pj'), '{"key":"k1","headline":"Storm closes schools","sources":[{"outlets":["AP"],"headline":"Storm closes schools","at":"2026-12-04T10:00:00Z"}]}'));
select tests.throws(format($q$select public.post_request(%L, %L, '{"key":"k2","headline":"h","sources":[{"headline":"h"}]}')$q$, tests.v('PA'), tests.v('pj')), 'PT409', 'one post at a time per character');
select tests.throws(format($q$select public.post_complete(%L, '{}', '[]', '[]', '{}', '{}', 0, 'm')$q$, tests.v('pr')), '42501', 'only the server completes a post');

:as_service
select tests.put('po', public.post_complete(tests.v('pr'), '{"key":"k1","headline":"Storm closes schools","outlets":["AP"],"sources":[]}',
  '[{"role":"headline","text":"Storm closes schools"},{"role":"sources","text":"AP"},{"role":"reports","text":"x"},{"role":"consequences","text":"y"},{"role":"follow","text":"z"}]',
  '[{"id":"outlets","ok":false,"block":true,"message":"Names Reuters"}]', '{"stress":"Tense"}', '{"input_tokens":10,"output_tokens":20}', 0.0123, 'claude-sonnet-5-5'));
select tests.ok((select status = 'draft' and story_key = 'k1' and jsonb_array_length(slides) = 5 from public.character_posts where id = tests.v('po')), 'draft saved');
select tests.ok((select status = 'succeeded' from public.agent_runs where id = tests.v('pr')), 'run succeeded');
select tests.ok((select amount = 0.0123 from public.resource_transactions where agent_run_id = tests.v('pr')), 'cost recorded');

:as_dir
select tests.throws(format($q$select public.post_decide(%L, %L, 'approved')$q$, tests.v('PA'), tests.v('po')), '22023', 'a failing block check stops approval');
select tests.throws(format($q$select public.post_edit(%L, %L, '[{"role":"headline","text":"a"}]', '[]', 7)$q$, tests.v('PA'), tests.v('po')), 'PT409', 'a stale edit is refused');
select tests.ok(public.post_edit(tests.v('PA'), tests.v('po'), '[{"role":"headline","text":"a"},{"role":"sources","text":"b"},{"role":"reports","text":"c"},{"role":"consequences","text":"d"},{"role":"follow","text":"e"}]',
  '[{"id":"outlets","ok":true,"block":true,"message":"ok"}]', 1) = 2, 'edit saved, version 2');
select public.post_decide(tests.v('PA'), tests.v('po'), 'approved');
select tests.ok((select status = 'approved' and decided_by is not null from public.character_posts where id = tests.v('po')), 'approved once checks pass');
select public.post_edit(tests.v('PA'), tests.v('po'), '[{"role":"headline","text":"a2"},{"role":"sources","text":"b"},{"role":"reports","text":"c"},{"role":"consequences","text":"d"},{"role":"follow","text":"e"}]', '[]', 2);
select tests.ok((select status = 'draft' from public.character_posts where id = tests.v('po')), 'editing an approved post returns it to draft');
select tests.throws(format($q$insert into public.character_posts (project_id, character_id, story_key, story, slides, created_by) values (%L, %L, 'k', '{}', '[]', %L)$q$, tests.v('PA'), tests.v('pj'), tests.v('dir')), '42501', 'no direct writes');

:as_dir
-- Conversations: a second character is required and must differ
select tests.put('pk', public.create_entity(tests.v('PA'), 'character', 'Kim', '{"summary":"x"}'));
select tests.throws(format($q$select public.post_request(%L, %L, '{"key":"c1","headline":"h","sources":[{"headline":"h"}]}', 'conversation', null)$q$, tests.v('PA'), tests.v('pk')), '22023', 'a conversation needs a second character');
select tests.throws(format($q$select public.post_request(%L, %L, '{"key":"c1","headline":"h","sources":[{"headline":"h"}]}', 'conversation', %L)$q$, tests.v('PA'), tests.v('pk'), tests.v('pk')), '22023', 'not the same character twice');
select tests.put('cr', public.post_request(tests.v('PA'), tests.v('pk'), '{"key":"c1","headline":"h","sources":[{"headline":"h"}]}', 'conversation', tests.v('pj')));
:as_service
select tests.put('cp', public.post_complete(tests.v('cr'), '{"key":"c1","headline":"h","outlets":[],"sources":[]}',
  '[{"role":"news","speaker":"a","name":"Kim","text":"a"},{"role":"reply","speaker":"b","name":"Jo","text":"b"}]', '[]', '{}', '{}', 0.001, 'claude-haiku-5-5'));
select tests.ok((select format = 'conversation' and partner_id = tests.v('pj') and character_id = tests.v('pk') from public.character_posts where id = tests.v('cp')), 'conversation saved with both characters');

:as_dir
-- News carousels (OpenAI drafts, Claude edits): a third format; caption edits
select tests.throws(format($q$select public.post_request(%L, %L, '{"key":"d1","headline":"h","sources":[{"headline":"h"}]}', 'dialogue', null)$q$, tests.v('PA'), tests.v('pj')), '22023', 'a news carousel needs a second character');
select tests.throws(format($q$select public.post_request(%L, %L, '{"key":"d1","headline":"h","sources":[{"headline":"h"}]}', 'video', %L)$q$, tests.v('PA'), tests.v('pj'), tests.v('pk')), '22023', 'unknown formats are refused');
:as_owner
update public.agent_runs set created_at = now() - interval '10 minutes' where project_id = tests.v('PA');
:as_dir
select tests.put('dr', public.post_request(tests.v('PA'), tests.v('pj'), '{"key":"d1","headline":"h","sources":[{"headline":"h"}]}', 'dialogue', tests.v('pk')));
-- Up to four characters, all different, only in news carousels
select tests.put('pl', public.create_entity(tests.v('PA'), 'character', 'Lee', '{"summary":"x"}'));
select tests.put('pm', public.create_entity(tests.v('PA'), 'character', 'Max', '{"summary":"x"}'));
select tests.throws(format($q$select public.post_request(%L, %L, '{"key":"d2","headline":"h","sources":[{"headline":"h"}]}', 'conversation', %L, array[%L]::uuid[])$q$, tests.v('PA'), tests.v('pl'), tests.v('pm'), tests.v('pj')), '22023', 'only news carousels take more characters');
select tests.throws(format($q$select public.post_request(%L, %L, '{"key":"d2","headline":"h","sources":[{"headline":"h"}]}', 'dialogue', %L, array[%L]::uuid[])$q$, tests.v('PA'), tests.v('pl'), tests.v('pm'), tests.v('pl')), '22023', 'the same character twice is refused');
select tests.throws(format($q$select public.post_request(%L, %L, '{"key":"d2","headline":"h","sources":[{"headline":"h"}]}', 'dialogue', %L, array[%L, %L, %L]::uuid[])$q$, tests.v('PA'), tests.v('pl'), tests.v('pm'), tests.v('pj'), tests.v('pk'), tests.v('PA')), '22023', 'four characters at most');
select tests.put('d4', public.post_request(tests.v('PA'), tests.v('pl'), '{"key":"d2","headline":"h","sources":[{"headline":"h"}]}', 'dialogue', tests.v('pm'), array[tests.v('pj'), tests.v('pk')]::uuid[]));
:as_service
select tests.put('dp4', public.post_complete(tests.v('d4'), '{"key":"d2","headline":"h","outlets":[],"sources":[]}', '[{"role":"hook","text":"a"}]', '[]', '{}', '{}', 0.05, 'gpt-6.2-sol + claude-sonnet-5-5'));
select tests.ok((select extra_ids = array[tests.v('pj'), tests.v('pk')]::uuid[] and partner_id = tests.v('pm') from public.character_posts where id = tests.v('dp4')), 'four-character carousel keeps its cast');
:as_owner
update public.character_posts set slides = (select jsonb_agg(jsonb_build_object('role', 'line', 'text', 'x')) from generate_series(1, 14)) where id = tests.v('dp4');
select tests.ok((select jsonb_array_length(slides) = 14 from public.character_posts where id = tests.v('dp4')), 'a 14-slide carousel fits');
:as_service
select tests.put('dp', public.post_complete(tests.v('dr'), '{"key":"d1","headline":"h","outlets":[],"sources":[]}', '[{"role":"hook","text":"a"}]', '[]', '{"caption":"old","trail":[{"step":"Draft"}]}', '{"input_tokens":10,"output_tokens":5}', 0.05, 'gpt-6.2-sol + claude-sonnet-5-5'));
:as_dir
select public.post_set_caption(tests.v('PA'), tests.v('dp'), '{"caption":"new caption","alt_text":["Slide 1"]}');
select tests.ok((select format = 'dialogue' and voice ->> 'caption' = 'new caption' and voice -> 'trail' is not null and model like 'gpt-%' from public.character_posts where id = tests.v('dp')), 'news carousel saved; caption edit keeps the model trail');
select tests.throws(format($q$select public.post_set_caption(%L, %L, '{"caption":"x"}')$q$, tests.v('PA'), tests.v('po')), 'PT404', 'captions are only for news carousels');

:as_outsider
select tests.throws(format($q$select public.post_set_caption(%L, %L, '{"caption":"x"}')$q$, tests.v('PA'), tests.v('dp')), 'PT404', 'outsiders can''t edit captions');
select tests.ok((select count(*) from public.character_posts where project_id = tests.v('PA')) = 0, 'outsiders see no posts');
select tests.throws(format($q$select public.post_request(%L, %L, '{"key":"k3","headline":"h","sources":[{"headline":"h"}]}')$q$, tests.v('PA'), tests.v('pj')), 'PT404', 'outsiders can''t ask for posts');
select tests.throws(format($q$select public.post_decide(%L, %L, 'rejected')$q$, tests.v('PA'), tests.v('po')), 'PT404', 'outsiders can''t decide');

:as_owner
select n, label from tests.results where not passed order by n;
select count(*) filter (where passed) as passed, count(*) filter (where not passed) as failed from tests.results;
do $$ begin if exists (select 1 from tests.results where not passed) then raise exception 'Character posts test suite FAILED'; end if; end $$;
