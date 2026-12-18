-- Directed views and one-time, approved emotional consequences.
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
select public.set_character_role(tests.v('b'),'supporting');
select tests.put('ab',public.relationship_approve(tests.v('film'),tests.v('a'),tests.v('b'),1,10,20,30,40,'A distrusts B',null,null,0));
select tests.put('ba',public.relationship_approve(tests.v('film'),tests.v('b'),tests.v('a'),1,90,75,35,5,'B trusts A',null,null,0));
select tests.ok((select count(*) from public.relationship_arcs where project_id=tests.v('film'))=2,'two directions recorded separately');
select tests.throws(format($q$select public.relationship_approve(%L,%L,%L,1,40,40,40,40,'stale',null,null,0)$q$,tests.v('film'),tests.v('a'),tests.v('b')),'PT409','stale approval rejected');
select tests.throws(format($q$select public.relationship_approve(%L,%L,%L,2,40,40,40,40,'future',%L,null,0)$q$,tests.v('film'),tests.v('a'),tests.v('b'),tests.v('ab')),'PT409','future days rejected');
select tests.throws(format($q$select public.relationship_approve(%L,%L,%L,1,40,40,40,40,'self',null,null,0)$q$,tests.v('film'),tests.v('a'),tests.v('a')),'22023','self pairing rejected');
select tests.throws(format($q$select public.relationship_approve(%L,%L,%L,1,101,40,40,40,'range',%L,null,0)$q$,tests.v('film'),tests.v('a'),tests.v('b'),tests.v('ab')),'23514','out of range rejected');
select tests.throws(format($q$select public.relationship_approve(%L,%L,%L,1,40,40,40,40,'stress',%L,null,5)$q$,tests.v('film'),tests.v('b'),tests.v('a'),tests.v('ba')),'22023','no stress without response');
select tests.put('turn',public.room_request(tests.v('film'),tests.v('b'),1,'Rehearsal','Test confrontation'));
:as_service
select public.start_agent_run(tests.v('turn'));
select public.room_complete(tests.v('turn'),jsonb_build_object('exercise','confrontation','previous',tests.v('ba'),'partner',tests.v('a'),'responding',true),'{}',0,'model');
:as_dir
select tests.ok((select count(*) from public.sim_state_changes where project_id=tests.v('film'))=0,'rehearsal alone has no effect');
select tests.throws(format($q$select public.relationship_approve(%L,%L,%L,1,40,40,40,40,'wrong',%L,%L,0)$q$,tests.v('film'),tests.v('a'),tests.v('b'),tests.v('ab'),tests.v('turn')),'22023','wrong speaker rejected');
select tests.put('newba',public.relationship_approve(tests.v('film'),tests.v('b'),tests.v('a'),1,85,70,35,8,'B questions A',tests.v('ba'),tests.v('turn'),3));
select tests.ok((select count(*) from public.sim_state_changes where project_id=tests.v('film') and character_id=tests.v('b') and d_stress=3)=1,'single approved effect');
select tests.ok((select count(*) from public.relationship_arcs where speaker=tests.v('a') and trust=10)=1,'reverse view unchanged');
select tests.throws(format($q$select public.relationship_approve(%L,%L,%L,1,40,40,40,40,'twice',%L,%L,3)$q$,tests.v('film'),tests.v('b'),tests.v('a'),tests.v('newba'),tests.v('turn')),'22023','run tied to original baseline');
select tests.throws($q$update public.relationship_arcs set trust=50$q$,'42501','history cannot be updated directly');
:as_owner
insert into public.project_members(project_id,user_id,project_role,access_level,accepted_at)
values(tests.v('film'),tests.v('committer'),'collaborator','commit',now());
select tests.claims('committer');
set role authenticated;
select tests.throws(format($q$select public.relationship_approve(%L,%L,%L,1,40,40,40,40,'commit',%L,null,0)$q$,tests.v('film'),tests.v('a'),tests.v('b'),tests.v('ab')),'42501','director approval required');
:as_outsider
select tests.ok(not exists(select from public.relationship_arcs),'outsider cannot read ratings');
:as_owner
select n, label from tests.results where not passed order by n;
select count(*) filter (where passed) as passed, count(*) filter (where not passed) as failed from tests.results;
do $$ begin if exists (select 1 from tests.results where not passed) then raise exception 'Relationship test suite FAILED'; end if; end $$;
