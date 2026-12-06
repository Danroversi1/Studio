-- STUDIO — post audiences: create, update, archive, limits, access.
\set ON_ERROR_STOP 1
\pset footer off
set client_min_messages = warning;
\set as_dir      'reset role; select tests.claims(''dir'');      set role authenticated;'
\set as_outsider 'reset role; select tests.claims(''outsider''); set role authenticated;'
\set as_owner    'reset role;'

:as_owner
delete from tests.results;

:as_dir
select tests.put('AU', public.create_project('Audience film', 'x'));
select tests.throws(format($q$select public.audience_save(%L, null, 'G', 'short')$q$, tests.v('AU')), '22023', 'a name and a real profile are required');
select tests.put('a1', public.audience_save(tests.v('AU'), null, 'General Population', 'People who encounter AI without recognizing where it is used.'));
select tests.ok((select name = 'General Population' and version = 1 from public.post_audiences where id = tests.v('a1')), 'audience created');
select public.audience_save(tests.v('AU'), tests.v('a1'), 'Everyday AI Stakeholder', 'People who encounter AI without recognizing where it is used, edited.');
select tests.ok((select name = 'Everyday AI Stakeholder' and version = 2 from public.post_audiences where id = tests.v('a1')), 'audience updated');
select tests.throws(format($q$insert into public.post_audiences (project_id, name, profile, created_by) values (%L, 'x', 'xxxxxxxxxxxxxxxxxxxxxx', %L)$q$, tests.v('AU'), tests.v('dir')), '42501', 'no direct writes');

:as_outsider
select tests.ok((select count(*) from public.post_audiences where project_id = tests.v('AU')) = 0, 'outsiders see no audiences');
select tests.throws(format($q$select public.audience_save(%L, null, 'Mine', 'An audience profile long enough.')$q$, tests.v('AU')), 'PT404', 'outsiders can''t add audiences');
select tests.throws(format($q$select public.audience_archive(%L, %L)$q$, tests.v('AU'), tests.v('a1')), 'PT404', 'outsiders can''t archive');

:as_dir
select public.audience_archive(tests.v('AU'), tests.v('a1'));
select tests.ok((select archived_at is not null from public.post_audiences where id = tests.v('a1')), 'archived');
select tests.throws(format($q$select public.audience_save(%L, %L, 'Back', 'An audience profile long enough.')$q$, tests.v('AU'), tests.v('a1')), 'PT404', 'archived audiences can''t be edited');

:as_owner
select n, label from tests.results where not passed order by n;
select count(*) filter (where passed) as passed, count(*) filter (where not passed) as failed from tests.results;
do $$ begin if exists (select 1 from tests.results where not passed) then raise exception 'Post audiences test suite FAILED'; end if; end $$;
