-- Append-only handoff, no approval or accidental prior-script replacement.
\set ON_ERROR_STOP 1
reset role;
begin;
delete from tests.results;
select tests.ok(not has_function_privilege('anon','public.screenplay_append_episode(uuid,text,uuid,uuid,text)','execute'),
  'anonymous clients cannot append');
select tests.claims('reviewer');
set local role authenticated;
select tests.throws($q$select public.screenplay_append_episode(tests.v('A'),'# EPISODE 01 — Title',null,null,null)$q$,
  '42501','reviewers cannot append');
reset role;
select tests.claims('dir');
set local role authenticated;
select tests.put('series', public.create_project('Episode handoff'));
select tests.put('first', public.screenplay_append_episode(tests.v('series'), E'# EPISODE 01 — One\n\nINT. LAB - DAY\n\nWait.',null,null,'One'));
select tests.put('script_item', public.open_screenplay(tests.v('series')));
select tests.throws($q$select public.screenplay_append_episode(tests.v('series'),'# EPISODE 02 — Two',null,null,null)$q$,
  'PT409','a stale empty parent cannot overwrite the first revision');
select tests.throws($q$select public.screenplay_append_episode(tests.v('series'),'# Episode 1 — New title',tests.v('first'),null,null)$q$,
  'PT409','leading zeros do not create another episode number');
select tests.throws($q$select public.screenplay_append_episode(tests.v('series'),E'# EPISODE 02 — Two\n## Episode 03 — Three',tests.v('first'),null,null)$q$,
  '22023','multiple episode blocks are refused');
select public.approve_revision(tests.v('first'),null);
select tests.throws($q$select public.screenplay_append_episode(tests.v('series'),'# EPISODE 02 — Two',tests.v('first'),null,null)$q$,
  'PT409','a changed approval rolls back the attempted revision');
select tests.ok((select count(*)=1 from public.versions where entity_id=tests.v('script_item')), 'no aborted revisions remain');
select tests.put('second',public.screenplay_append_episode(tests.v('series'), E'# EPISODE 02 — Two\n\nINT. LAB - DAY\n\nGo.',
  tests.v('first'),tests.v('first'),'Two'));
select tests.ok((select content->>'body'=E'# EPISODE 01 — One\n\nINT. LAB - DAY\n\nWait.\n\n# EPISODE 02 — Two\n\nINT. LAB - DAY\n\nGo.'
  and parent_version_id=tests.v('first') and base_version_id=tests.v('first') and status='submitted'
  and version_number=2 and change_summary='Two' from public.versions where id=tests.v('second')),
  'exact previous text with new proposal and correct lineage');
select tests.ok((select current_version_id=tests.v('first') from public.entities where id=tests.v('script_item')), 'approval is unchanged');
select tests.throws($q$select public.screenplay_append_episode(tests.v('series'),'# EPISODE 03 — Three',tests.v('first'),tests.v('first'),null)$q$,
  'PT409','an approved but stale parent cannot replace newer work');
reset role;
select n, passed, label, detail from tests.results order by n;
do $$ begin
  if exists (select 1 from tests.results where not passed) then raise exception 'Screenplay append tests failed'; end if;
end $$;
rollback;
