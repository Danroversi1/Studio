-- STUDIO — the cloud mood judge (Cloudflare Workers AI): choosing it, one judge per film,
-- server-only claims for that film, in order, completion/failure, access.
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
select tests.put('CA', public.create_project('Cloud mood film', 'x'));
select tests.put('cj', public.create_entity(tests.v('CA'), 'character', 'Jo', '{"summary":"x"}'));
select public.set_character_role(tests.v('cj'), 'protagonist');
select tests.put('CB', public.create_project('Computer mood film', 'x'));
select tests.put('ck', public.create_entity(tests.v('CB'), 'character', 'Kim', '{"summary":"x"}'));
select public.set_character_role(tests.v('ck'), 'protagonist');
:as_owner
insert into public.renderer_devices (id, user_id, name, token_hash)
  select gen_random_uuid(), tests.v('dir'), 'Cloud test Mac', repeat('c', 64);
select tests.put('cdv', (select id from public.renderer_devices where token_hash = repeat('c', 64)));

-- One judge per film
:as_dir
select public.mood_set_judge(tests.v('CA'), tests.v('cdv'));
select public.mood_set_judge_cloud(tests.v('CA'), true);
select tests.ok((select judge_cloud and judge_device is null from public.bubble_settings where project_id = tests.v('CA')), 'choosing the cloud clears the computer');
select public.mood_set_judge(tests.v('CA'), tests.v('cdv'));
select tests.ok((select not judge_cloud and judge_device = tests.v('cdv') from public.bubble_settings where project_id = tests.v('CA')), 'choosing a computer turns the cloud off');
select public.mood_set_judge_cloud(tests.v('CA'), true);
select public.mood_set_judge(tests.v('CB'), tests.v('cdv'));

-- Claims: only the cloud film's days, oldest first, one per character at a time
:as_service
select tests.put('c1', public.mood_queue(tests.v('CA'), tests.v('cj'), date '2026-12-01', '{"items":[{"key":"a"}],"rules":[{"id":"r"}]}', true));
select tests.put('c2', public.mood_queue(tests.v('CA'), tests.v('cj'), date '2026-12-02', '{"items":[{"key":"b"}],"rules":[{"id":"r"}]}', true));
select tests.put('k1', public.mood_queue(tests.v('CB'), tests.v('ck'), date '2026-12-01', '{"items":[{"key":"c"}],"rules":[{"id":"r"}]}', true));
select tests.ok(public.mood_claim_cloud(tests.v('CB')) is null, 'a film judged by a computer gives the cloud nothing');
select tests.ok(public.mood_claim(tests.v('cdv')) = tests.v('k1'), 'the computer still gets its own film''s day, not the cloud film''s');
select tests.ok(public.mood_claim_cloud(tests.v('CA')) = tests.v('c1'), 'oldest cloud day first');
select tests.ok((select device_id is null and claimed_at is not null and attempts = 1 from public.mood_days where id = tests.v('c1')), 'claimed by the cloud');
select tests.ok(public.mood_claim_cloud(tests.v('CA')) is null, 'the next day waits for the earlier one');
select tests.throws(format($q$select public.mood_complete_cloud(%L, '[]', 'm')$q$, tests.v('k1')), 'PT404', 'the cloud can''t complete a computer''s job');
select public.mood_complete_cloud(tests.v('c1'), '[{"item_key":"a","rule_id":"r","relation":-1,"reason":"x"}]', 'Cloudflare meta/llama');
select tests.ok((select status = 'judged' and model like 'Cloudflare%' from public.mood_days where id = tests.v('c1')), 'judged in the cloud');
select public.mood_put_score(tests.v('c1'), 5, -1, 0, 3);
select tests.ok(public.mood_claim_cloud(tests.v('CA')) = tests.v('c2'), 'then the next day');
select public.mood_fail_cloud(tests.v('c2'), 'Cloudflare answered 500.');
select tests.ok((select status = 'waiting' and claimed_at is null and error like 'Cloudflare%' from public.mood_days where id = tests.v('c2')), 'a failure frees the day');
update public.mood_days set attempts = 3 where id = tests.v('c2');
select tests.ok(public.mood_claim_cloud(tests.v('CA')) is null, 'nothing left for the cloud');
select tests.ok((select status from public.mood_days where id = tests.v('c2')) = 'failed', 'retries are bounded');

-- Access
:as_outsider
select tests.throws(format($q$select public.mood_set_judge_cloud(%L, true)$q$, tests.v('CA')), 'PT404', 'outsiders can''t choose the judge');
select tests.throws(format($q$select public.mood_claim_cloud(%L)$q$, tests.v('CA')), '42501', 'cloud claims are server-only');
:as_dir
select tests.throws(format($q$select public.mood_complete_cloud(%L, '[]', 'm')$q$, tests.v('c2')), '42501', 'she can''t write judgments directly');

:as_owner
select n, label from tests.results where not passed order by n;
select count(*) filter (where passed) as passed, count(*) filter (where not passed) as failed from tests.results;
do $$ begin if exists (select 1 from tests.results where not passed) then raise exception 'Cloud mood judge test suite FAILED'; end if; end $$;
