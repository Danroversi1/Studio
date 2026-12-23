-- Inert, disabled schedules in the disposable migration suite. No worker calls.
\set ON_ERROR_STOP 1
reset role;
begin;
delete from tests.results;
do $$
declare
  who text;
  rpc text := 'public.rehearsal_route_save(uuid,int,int,bool)';
begin
  foreach who in array array['anon','authenticated','service_role'] loop
    perform tests.ok(not has_table_privilege(who,'public.rehearsal_route_settings',
      'insert,update,delete,references,truncate,trigger'),who||' cannot write settings directly');
    perform tests.ok(has_function_privilege(who,rpc,'execute')=(who='authenticated'),
      who||' preference RPC grant');
  end loop;
  perform tests.ok(not has_any_column_privilege('anon','public.rehearsal_route_settings','select')
    and not has_any_column_privilege('anon','public.rehearsal_route_policy','select'),'no anonymous access');
end $$;

select tests.claims('dir');
set local role authenticated;
select tests.put('routes',public.create_project('Route policy test'));
select tests.put('untouched',public.create_project('Other film'));
select tests.ok(not exists(select from public.rehearsal_route_policy where project_id=tests.v('routes')),
  'no policy on a new film');
select tests.throws($q$select public.rehearsal_route_save(tests.v('routes'),0,0,null)$q$,
  '22023','malformed preference rejected');
select tests.throws($q$select public.rehearsal_route_save(tests.v('routes'),0,1,true)$q$,
  'PT409','a missing schedule cannot satisfy a stale version');
select tests.ok(public.rehearsal_route_save(tests.v('routes'),0,0,true)=1,'director stages a preference');
select tests.ok((select enabled and not current_enabled and schedule_version=0
  from public.rehearsal_route_policy where project_id=tests.v('routes'))
  and not exists(select from public.rehearsal_schedules where project_id=tests.v('routes')),
  'staging does not create a schedule');
select tests.throws($q$select public.rehearsal_route_save(tests.v('routes'),0,0,false)$q$,
  'PT409','cannot replace a concurrent preference');
reset role;
insert into public.rehearsal_schedules(project_id,enabled,version)
  values(tests.v('routes'),false,1),(tests.v('untouched'),false,1);
insert into public.project_members(project_id,user_id,project_role,access_level,accepted_at)
  values(tests.v('routes'),tests.v('committer'),'collaborator','commit',now());
select tests.put('first_gen',(select generation from public.rehearsal_schedules where project_id=tests.v('routes')));
set local role authenticated;
select tests.throws($q$select public.rehearsal_route_save(tests.v('routes'),1,0,false)$q$,
  'PT409','schedule changed since the tab loaded');
select tests.ok((select current_enabled from public.rehearsal_route_policy where project_id=tests.v('routes')),
  'first generation inherits the staged choice');
select tests.ok(public.rehearsal_route_save(tests.v('routes'),1,1,false)=2,'turn off for a future generation');
select tests.ok(public.rehearsal_route_save(tests.v('routes'),2,1,true)=3,'change the staged preference again');
select tests.ok(public.rehearsal_route_save(tests.v('routes'),3,1,false)=4,'last staged preference wins');
select tests.ok((select current_enabled and not enabled and version=4
  from public.rehearsal_route_policy where project_id=tests.v('routes'))
  and (select generation=tests.v('first_gen') and not enabled and version=1
    from public.rehearsal_schedules where project_id=tests.v('routes'))
  and not exists(select from public.rehearsal_route_policy where project_id=tests.v('untouched')),
  'repeated writes preserve the original policy and leave all schedules and other films unchanged');
select tests.claims('committer');
select tests.ok(not exists(select from public.rehearsal_route_policy where project_id=tests.v('routes'))
  and not exists(select from public.rehearsal_route_settings where project_id=tests.v('routes')),
  'commit access alone cannot read this policy');
select tests.throws($q$select public.rehearsal_route_save(tests.v('routes'),4,1,true)$q$,
  '42501','commit access alone cannot change this policy');
select tests.claims('outsider');
select tests.throws($q$select public.rehearsal_route_save(tests.v('routes'),4,1,true)$q$,
  'PT404','outsider cannot change a setting');
reset role;
update public.rehearsal_schedules set version=2 where project_id=tests.v('routes');
set local role service_role;
select tests.ok((select current_enabled from public.rehearsal_route_policy where project_id=tests.v('routes')),
  'worker still sees the pinned policy after a schedule version change');
reset role;
update public.rehearsal_schedules set version=3,generation=gen_random_uuid() where project_id=tests.v('routes');
set local role service_role;
select tests.ok((select not current_enabled from public.rehearsal_route_policy where project_id=tests.v('routes')),
  'worker sees the staged choice only after the generation changes');
reset role;
select tests.claims('dir');
set local role authenticated;
select tests.ok(public.rehearsal_route_save(tests.v('routes'),4,3,true)=5,'new generation may stage another policy');
select tests.ok((select not current_enabled and enabled from public.rehearsal_route_policy where project_id=tests.v('routes')),
  'preserve the new generation when changing a future preference');
select tests.ok(public.rehearsal_route_save(tests.v('untouched'),0,1,true)=1,'stage a first change on an existing schedule');
select tests.ok((select not current_enabled and enabled from public.rehearsal_route_policy where project_id=tests.v('untouched')),
  'a schedule that predates the preference stays off even before its first run');
reset role;
select n,passed,label,detail from tests.results order by n;
do $$ begin
  if exists (select 1 from tests.results where not passed) then raise exception 'Route setting tests failed'; end if;
end $$;
rollback;
