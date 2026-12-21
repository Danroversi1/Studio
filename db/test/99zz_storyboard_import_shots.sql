-- Scope, provenance, atomicity and duplicate protection on a disposable project.
\set ON_ERROR_STOP 1
reset role;
begin;
delete from tests.results;
select tests.ok(not has_function_privilege('anon', 'public.storyboard_import_shots(uuid,text,jsonb)', 'execute'),
  'anonymous clients cannot import');
select tests.claims('reviewer');
set local role authenticated;
select tests.throws($q$select public.storyboard_import_shots(tests.v('A'),'New cut','[]')$q$,
  '42501','review access cannot import');
reset role;
select tests.claims('outsider');
set local role authenticated;
select tests.throws($q$select public.storyboard_import_shots(tests.v('A'),'New cut','[]')$q$,
  '42501','outsiders cannot import into a different project');
reset role;
select tests.claims('editor');
set local role authenticated;
select tests.put('pasted', public.storyboard_import_shots(tests.v('A'),'A new cut',
  '[{"content":{"shotNumber":"B01a","action":"The notice.","durationS":2},"notes":"Hold on the letters."},
    {"content":{"shotNumber":"B01b","action":"Eyes closed.","durationS":58,"dialogue":"Give me a minute."}}]'));
select tests.ok((select settings->>'aspect' = '0.5625' and project_id = tests.v('A') and created_by = tests.v('editor')
  from public.storyboard_sequences where id = tests.v('pasted')), 'new 9:16 board belongs to the editor’s film');
select tests.ok((select array_agg(content->>'shotNumber' order by position) = array['B01a','B01b']
  and bool_and(state='proposed' and not locked and approved_revision is null and revision=1 and origin='agent'
    and composition->>'aspect'='0.5625' and created_by=tests.v('editor'))
  from public.storyboard_shots where sequence_id=tests.v('pasted')), 'ordered, editable proposals with no approvals');
select tests.ok((select count(*)=2 and bool_and(r.content=s.content) from public.storyboard_shot_revisions r
  join public.storyboard_shots s on s.id=r.shot_id where s.sequence_id=tests.v('pasted')), 'one saved revision per shot');
select tests.ok((select notes='Hold on the letters.' from public.storyboard_shots
  where sequence_id=tests.v('pasted') order by position limit 1), 'shot note survives the import');
select tests.throws($q$select public.storyboard_import_shots(tests.v('A'),' A NEW CUT ',
  '[{"content":{"shotNumber":"B01","action":"Different.","durationS":60}}]')$q$,
  'PT409','duplicate title cannot create another board or replace one');
select tests.throws($q$select public.storyboard_import_shots(tests.v('A'),'Invalid duration',
  '[{"content":{"shotNumber":"A","action":"Too short.","durationS":59.9}}]')$q$,
  '22023','incomplete timing rejected after writes');
select tests.throws($q$select public.storyboard_import_shots(tests.v('A'),'Repeated number',
  '[{"content":{"shotNumber":"A","action":"Open.","durationS":30}},{"content":{"shotNumber":"a","action":"Close.","durationS":30}}]')$q$,
  '22023','repeated shot number rejected after first write');
select tests.throws($q$select public.storyboard_import_shots(tests.v('A'),'Invalid state',
  '[{"content":{"shotNumber":"A","action":"Open.","durationS":60,"state":"approved"}}]')$q$,
  '22023','caller cannot supply an approval');
select tests.ok(not exists(select 1 from public.entities where project_id=tests.v('A')
  and name in ('Invalid duration','Repeated number','Invalid state')), 'failed imports leave no partial entities');
select tests.ok((select count(*)=2 from public.storyboard_shots where sequence_id=tests.v('pasted')), 'original frames unchanged');
reset role;
select n, passed, label, detail from tests.results order by n;
do $$ begin
  if exists (select 1 from tests.results where not passed) then
    raise exception 'Shot list import tests failed';
  end if;
end $$;
rollback;
