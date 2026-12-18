-- Character Room. Verify access, billing, chronological integrity and isolation.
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
select tests.put('film', public.create_project('Rehearsal', 'x'));
select tests.put('a', public.create_entity(tests.v('film'),'character','A','{"summary":"x"}'));
select tests.put('b', public.create_entity(tests.v('film'),'character','B','{"summary":"x"}'));
select tests.put('value', public.room_record(tests.v('film'),tests.v('a'),1,'Commitment','Be open','{"weight":80}',null,null));
select tests.throws(format($q$select public.room_record(%L,%L,1,'Stake','Test','{"weight":-40}',%L,null)$q$,tests.v('film'),tests.v('b'),tests.v('value')),'P0001','another character cannot inherit a value');
select tests.throws(format($q$select public.room_request(%L,%L,2,'Diary','Test')$q$,tests.v('film'),tests.v('a')),'P0001','future day refused');
select tests.put('run',public.room_request(tests.v('film'),tests.v('a'),1,'Interview','What changed?'));
select tests.throws(format($q$select public.room_complete(%L,'{}','{}',0,'model')$q$,tests.v('run')),'42501','only service can complete');
:as_service
select public.start_agent_run(tests.v('run'));
select public.room_complete(tests.v('run'),'{"line":"I hid it."}','{"input_tokens":100}',0.01,'model');
:as_owner
select tests.ok(exists(select from public.resource_transactions where agent_run_id=tests.v('run')),'turn is charged');
select tests.ok(not exists(select from public.character_profiles where entity_id=tests.v('a') and proposed<>'[]'::jsonb),'no partner proposal created');
:as_dir
select tests.ok((select count(*) from public.character_beats where project_id=tests.v('film'))=1,'improv is outside history');
select tests.throws(format($q$select public.room_record(%L,%L,1,'Expression','Test','{}',null,%L)$q$,tests.v('film'),tests.v('b'),tests.v('run')),'P0001','cannot transfer a line');
select tests.put('exception',public.room_record(tests.v('film'),tests.v('a'),1,'Exception','I hid it.','{}',tests.v('value'),tests.v('run')));
select tests.put('wrong',public.room_record(tests.v('film'),tests.v('a'),1,'Revelation','Wrong fact','{}',null,null));
select tests.throws(format($q$select public.room_withdraw(%L,%L,%L,'Correction')$q$,tests.v('film'),tests.v('b'),tests.v('wrong')),'PT409','cross-character withdrawal blocked');
select tests.throws(format($q$select public.room_withdraw(%L,%L,%L,'   ')$q$,tests.v('film'),tests.v('a'),tests.v('wrong')),'22023','reason is required');
select tests.throws(format($q$select public.room_withdraw(%L,%L,%L,'Correction')$q$,tests.v('film'),tests.v('a'),tests.v('value')),'PT409','linked commitment protected');
select public.room_withdraw(tests.v('film'),tests.v('a'),tests.v('wrong'),'Wrong day');
select tests.ok(not exists(select from public.character_beats where id=tests.v('wrong') and withdrawn_at is null),'withdrawn fact leaves active history');
select tests.ok(exists(select from public.character_beats where id=tests.v('wrong') and body='Wrong fact' and withdrawn_by=tests.v('dir') and withdrawal_reason='Wrong day' and withdrawn_at is not null),'audit information retained');
select tests.throws(format($q$select public.room_withdraw(%L,%L,%L,'Overwrite')$q$,tests.v('film'),tests.v('a'),tests.v('wrong')),'PT409','reason immutable');
select public.room_withdraw(tests.v('film'),tests.v('a'),tests.v('exception'),'Wrong value');
select public.room_withdraw(tests.v('film'),tests.v('a'),tests.v('value'),'Incorrect');
select tests.throws(format($q$select public.room_record(%L,%L,1,'Stake','Test','{"weight":10}',%L,null)$q$,tests.v('film'),tests.v('a'),tests.v('value')),'P0001','cannot link to withdrawn commitment');
select tests.put('keep',public.room_record(tests.v('film'),tests.v('a'),1,'Expression','Keep','{}',null,null));
select tests.throws(format($q$select public.room_record(%L,%L,1,'Exception','Again','{}',null,%L)$q$,tests.v('film'),tests.v('a'),tests.v('run')),'23505','cannot approve twice');
:as_owner
insert into public.project_members(project_id,user_id,project_role,access_level,accepted_at)
values(tests.v('film'),tests.v('committer'),'collaborator','commit',now());
select tests.claims('committer');
set role authenticated;
select tests.throws(format($q$select public.room_record(%L,%L,1,'Revelation','Test','{}',null,null)$q$,tests.v('film'),tests.v('a')),'42501','commit access alone cannot approve');
select tests.throws(format($q$select public.room_withdraw(%L,%L,%L,'Correction')$q$,tests.v('film'),tests.v('a'),tests.v('keep')),'42501','commit permission cannot withdraw');
:as_outsider
select tests.ok(not exists(select from public.character_beats),'history private');
select tests.throws(format($q$select public.room_record(%L,%L,1,'Revelation','Test','{}',null,null)$q$,tests.v('film'),tests.v('a')),'PT404','outsider cannot approve');
:as_owner
select n, label from tests.results where not passed order by n;
select count(*) filter (where passed) as passed, count(*) filter (where not passed) as failed from tests.results;
do $$ begin if exists (select 1 from tests.results where not passed) then raise exception 'Room test suite FAILED'; end if; end $$;
