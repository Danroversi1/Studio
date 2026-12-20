-- Uses the disposable database test harness and rolls back its fixtures.
\set ON_ERROR_STOP 1
\pset footer off
\set as_dir      'reset role; select tests.claims(''dir'');      set role authenticated;'
\set as_outsider 'reset role; select tests.claims(''outsider''); set role authenticated;'
\set as_owner    'reset role;'
:as_owner
begin;
delete from tests.results;
:as_dir
select tests.put('film',public.create_project('Perspectives','x'));
select tests.put('other',public.create_project('Other film','x'));
select tests.put('a',public.create_entity(tests.v('film'),'character','A','{"summary":"x"}'));
select tests.put('b',public.create_entity(tests.v('film'),'character','B','{"summary":"x"}'));
select tests.put('c',public.create_entity(tests.v('other'),'character','C','{"summary":"x"}'));
select tests.put('root',public.concern_approve(tests.v('film'),tests.v('a'),1,'open','A warning',50,
 p_kind=>'Fear',p_title=>'Lost trust',p_settle_when=>'An apology',p_fade=>2));
select tests.put('rise',public.concern_approve(tests.v('film'),tests.v('a'),1,'reinforce','The door shut',70,
 tests.v('root'),tests.v('root')));
select tests.throws($q$select public.perspective_record(tests.v('film'),tests.v('b'),tests.v('root'),null,1,null,'x',null,false)$q$,'P0001','cannot borrow another observer’s source');
select tests.throws($q$select public.perspective_record(tests.v('other'),tests.v('c'),tests.v('root'),null,1,null,'x',null,false)$q$,'P0001','cannot borrow another film’s source');
select tests.throws($q$select public.perspective_record(tests.v('film'),tests.v('a'),tests.v('root'),tests.v('a'),1,null,'x','ask for help',false)$q$,'P0001','no self partner');
select tests.throws($q$select public.perspective_record(tests.v('film'),tests.v('a'),tests.v('root'),tests.v('c'),1,null,'x','ask for help',false)$q$,'P0001','no foreign partner');
select tests.throws($q$select public.perspective_record(tests.v('film'),tests.v('a'),tests.v('root'),tests.v('b'),1,null,'x',null,false)$q$,'P0001','partner requires expectation');
select tests.throws($q$select public.perspective_record(tests.v('film'),tests.v('a'),tests.v('root'),null,1,null,'x','ask for help',false)$q$,'P0001','expectation requires partner');
select tests.throws($q$select public.perspective_record(tests.v('film'),tests.v('a'),tests.v('root'),null,1,null,E' \t ',null,false)$q$,'P0001','blank interpretation');
select tests.throws($q$select public.perspective_record(tests.v('film'),tests.v('a'),tests.v('root'),null,1,null,repeat('x',501),null,false)$q$,'P0001','long interpretation');
select tests.throws($q$select public.perspective_record(tests.v('film'),tests.v('a'),tests.v('root'),tests.v('b'),1,null,'x','confess a secret',false)$q$,'P0001','no free text expectations');

select tests.put('memory',public.perspective_record(tests.v('film'),tests.v('a'),tests.v('root'),null,1,null,'  I felt betrayed  ',null,false));
select tests.put('belief',public.perspective_record(tests.v('film'),tests.v('a'),tests.v('rise'),tests.v('b'),1,null,'B is avoiding me','  hold back  ',true));
select tests.ok(exists(select from public.character_perspectives where id=tests.v('memory') and not use_in_room
 and interpretation='I felt betrayed' and expectation is null and partner_id is null),'memory without partner and room off');
select tests.throws($q$select public.perspective_record(tests.v('film'),tests.v('a'),tests.v('rise'),tests.v('b'),1,null,'x','ask for help',false)$q$,'P0001','no double opening');
select tests.throws($q$select public.perspective_record(tests.v('film'),tests.v('a'),tests.v('rise'),null,1,tests.v('belief'),'x',null,false)$q$,'P0001','immutable partner');
select tests.throws($q$select public.perspective_record(tests.v('film'),tests.v('a'),tests.v('rise'),tests.v('b'),1,tests.v('memory'),'x','ask for help',false)$q$,'P0001','no cross-source revision');
select tests.throws($q$update public.character_perspectives set use_in_room=true$q$,'42501','no direct updates');
select tests.throws($q$insert into public.character_perspectives default values$q$,'42501','no direct inserts');
select tests.throws($q$delete from public.character_perspectives$q$,'42501','no direct deletes');

:as_owner
update public.sim_settings set clock_day=1 where project_id=tests.v('film');
:as_dir
select tests.throws($q$select public.perspective_record(tests.v('film'),tests.v('a'),tests.v('rise'),tests.v('b'),1,tests.v('belief'),'x','ask for help',false)$q$,'P0001','closed day');
select tests.put('revision',public.perspective_record(tests.v('film'),tests.v('a'),tests.v('rise'),tests.v('b'),2,tests.v('belief'),'B was shaken','ask for evidence',false));
select tests.ok(exists(select from public.character_perspectives where id=tests.v('belief') and use_in_room
 and expectation='hold back' and day=1),'prior day remains intact');
select tests.ok(exists(select from public.character_perspectives where id=tests.v('revision') and not use_in_room
 and previous_id=tests.v('belief') and day=2),'dated revision can revoke room access');
select tests.throws($q$select public.perspective_record(tests.v('film'),tests.v('a'),tests.v('rise'),tests.v('b'),2,tests.v('belief'),'x','ask for help',true)$q$,'P0001','stale edit');
select tests.throws($q$select public.perspective_withdraw(tests.v('film'),tests.v('a'),tests.v('revision'),1,'x')$q$,'P0001','withdrawal checks open day');
select tests.throws($q$select public.perspective_withdraw(tests.v('film'),tests.v('a'),tests.v('belief'),2,'x')$q$,'P0001','latest first');
select tests.throws($q$select public.perspective_withdraw(tests.v('film'),tests.v('b'),tests.v('revision'),2,'x')$q$,'P0001','wrong observer');
select tests.throws($q$select public.perspective_withdraw(tests.v('film'),tests.v('a'),tests.v('revision'),2,'  ')$q$,'P0001','reason required');
select tests.throws($q$select public.perspective_withdraw(tests.v('film'),tests.v('a'),tests.v('revision'),2,repeat('x',501))$q$,'P0001','reason bounded');
select public.perspective_withdraw(tests.v('film'),tests.v('a'),tests.v('revision'),2,'  Misread  ');
select tests.ok(exists(select from public.character_perspectives where id=tests.v('revision') and withdrawn_at is not null
 and withdrawal_reason='Misread' and withdrawn_by=tests.v('dir') and created_by=tests.v('dir')
 and interpretation='B was shaken'),'withdrawal keeps original wording and author');
select tests.put('fixed',public.perspective_record(tests.v('film'),tests.v('a'),tests.v('rise'),tests.v('b'),2,tests.v('belief'),'B needs time','press for a decision',false));
select public.concern_approve(tests.v('film'),tests.v('a'),2,'withdraw','Mistaken evidence',0,tests.v('root'),tests.v('rise'));
select tests.throws($q$select public.perspective_record(tests.v('film'),tests.v('a'),tests.v('rise'),tests.v('b'),2,tests.v('fixed'),'x','ask for help',false)$q$,'P0001','withdrawn source');
select tests.ok(not exists(select from public.sim_state_changes where project_id=tests.v('film')),'no score changes');

:as_owner
insert into public.project_members(project_id,user_id,project_role,access_level,accepted_at)
values(tests.v('film'),tests.v('committer'),'collaborator','commit',now());
select tests.claims('committer');
set role authenticated;
select tests.ok(not exists(select from public.character_perspectives where project_id=tests.v('film')),'director-only read');
select tests.throws($q$select public.perspective_record(tests.v('film'),tests.v('a'),tests.v('root'),null,2,tests.v('memory'),'x',null,false)$q$,'42501','collaborator blocked');
select tests.throws($q$select public.perspective_withdraw(tests.v('film'),tests.v('a'),tests.v('memory'),2,'x')$q$,'42501','collaborator cannot withdraw');
:as_outsider
select tests.throws($q$select public.perspective_withdraw(tests.v('film'),tests.v('a'),tests.v('memory'),2,'x')$q$,'PT404','outsider blocked');
:as_owner
select n,label,detail from tests.results where not passed;
do $$ begin if exists(select from tests.results where not passed) then raise exception 'Perspective tests failed'; end if; end $$;
rollback;
