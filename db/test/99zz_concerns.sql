-- Concern history and boundaries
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
select tests.put('value', public.room_record(tests.v('film'),tests.v('a'),1,'Commitment','Be open','{"weight":80}',null,null));
select tests.put('stake',public.room_record(tests.v('film'),tests.v('a'),1,'Stake','Trials restart','{"weight":-30}',tests.v('value'),null));
select tests.put('b',public.create_entity(tests.v('film'),'character','B','{"summary":"x"}'));
select tests.put('event',public.sim_event_add(tests.v('film'),jsonb_build_object('title','Warning','characters',jsonb_build_array(jsonb_build_object('character_id',tests.v('a'),'d_stress',10))),null));
select public.sim_event_decide(tests.v('film'),tests.v('event'),'approve',1);
select tests.put('root',public.concern_approve(tests.v('film'),tests.v('a'),1,'open','Origin',80,p_kind=>'Fear',p_title=>'Lost control',p_settle_when=>'Independent audit',p_fade=>5,p_stake=>tests.v('stake')));
select tests.throws(format($q$select public.concern_approve(%L,%L,1,'open','Origin',80,p_kind=>'Fear',p_title=>'Risk',p_settle_when=>'Audit',p_fade=>5,p_stake=>%L)$q$,tests.v('film'),tests.v('b'),tests.v('stake')),'P0001','other character stake');
select tests.throws(format($q$select public.concern_approve(%L,%L,1,'open','Origin',80,p_kind=>'Fear',p_title=>'Risk',p_settle_when=>'Audit',p_fade=>5,p_event=>%L)$q$,tests.v('film'),tests.v('b'),tests.v('event')),'P0001','other character event');
select tests.throws(format($q$select public.concern_approve(%L,%L,1,'reinforce','  ORIGIN ',90,%L,%L)$q$,tests.v('film'),tests.v('a'),tests.v('root'),tests.v('root')),'P0001','repeated manual evidence');
select tests.put('rise',public.concern_approve(tests.v('film'),tests.v('a'),1,'reinforce','Risk',90,tests.v('root'),tests.v('root'),tests.v('event')));
select tests.ok(exists(select from public.character_concerns where id=tests.v('rise') and event_title='Warning' and event_version=1),'approved snapshot');
select tests.throws(format($q$select public.concern_approve(%L,%L,1,'counter','Safer',50,%L,%L,%L)$q$,tests.v('film'),tests.v('a'),tests.v('root'),tests.v('rise'),tests.v('event')),'23505','same event twice');
select tests.throws(format($q$select public.concern_approve(%L,%L,1,'counter','Safer',50,%L,%L)$q$,tests.v('film'),tests.v('a'),tests.v('root'),tests.v('root')),'P0001','stale editor');
:as_owner
update public.sim_settings set clock_day=3 where project_id=tests.v('film');
:as_dir
select tests.throws(format($q$select public.concern_approve(%L,%L,1,'counter','Safer',50,%L,%L)$q$,tests.v('film'),tests.v('a'),tests.v('root'),tests.v('rise')),'P0001','stale day');
select tests.throws(format($q$select public.concern_approve(%L,%L,4,'counter','Safer',75,%L,%L)$q$,tests.v('film'),tests.v('a'),tests.v('root'),tests.v('rise')),'P0001','counter must lower faded level');
select tests.put('fall',public.concern_approve(tests.v('film'),tests.v('a'),4,'counter','Safer',60,tests.v('root'),tests.v('rise')));
select tests.put('done',public.concern_approve(tests.v('film'),tests.v('a'),4,'resolve','Audited',0,tests.v('root'),tests.v('fall')));
select tests.throws(format($q$select public.concern_approve(%L,%L,4,'reinforce','Unsafe',75,%L,%L)$q$,tests.v('film'),tests.v('a'),tests.v('root'),tests.v('done')),'P0001','closed requires reopening');
select tests.put('again',public.concern_approve(tests.v('film'),tests.v('a'),4,'reopen','New finding',70,tests.v('root'),tests.v('done')));
select public.concern_approve(tests.v('film'),tests.v('a'),4,'withdraw','False alarm',0,tests.v('root'),tests.v('again'));
select tests.ok(exists(select from public.character_concerns where id=tests.v('again') and withdrawn_at is not null and withdrawal_reason='False alarm' and note='New finding'),'audit preserved');
select tests.ok((select count(*)=1 and sum(d_stress)=10 from public.sim_state_changes where character_id=tests.v('a')),'no duplicate stress');
:as_owner
insert into public.project_members(project_id,user_id,project_role,access_level,accepted_at)
values(tests.v('film'),tests.v('committer'),'collaborator','commit',now());
select tests.claims('committer');
set role authenticated;
select tests.ok(not exists(select from public.character_concerns),'director only');
select tests.throws(format($q$select public.concern_approve(%L,%L,4,'withdraw','Oops',0,%L,%L)$q$,tests.v('film'),tests.v('a'),tests.v('root'),tests.v('done')),'42501','collaborator blocked');
:as_outsider
select tests.throws(format($q$select public.concern_approve(%L,%L,4,'withdraw','Oops',0,%L,%L)$q$,tests.v('film'),tests.v('a'),tests.v('root'),tests.v('done')),'PT404','outsider blocked');
:as_owner
select n,label from tests.results where not passed;
do $$ begin if exists(select from tests.results where not passed) then raise exception 'Concern tests failed'; end if; end $$;
