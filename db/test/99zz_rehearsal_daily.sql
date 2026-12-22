-- The daily clock advances rehearsal only. Test as each API role, not the table owner.
\set ON_ERROR_STOP 1
reset role;
begin;
delete from tests.results;
select tests.ok(not has_table_privilege('anon','public.rehearsal_schedules','select')
  and not has_any_column_privilege('anon','public.rehearsal_runs','select'), 'anonymous clients cannot read');
select tests.ok(not has_column_privilege('authenticated','public.rehearsal_runs','lease','select'),
  'worker capability stays private');
select tests.ok(not has_table_privilege('authenticated','public.rehearsal_runs','insert,update,delete')
  and not has_table_privilege('authenticated','public.rehearsal_schedules','insert,update,delete')
  and not has_table_privilege('service_role','public.rehearsal_runs','insert,update,delete'),
  'client and worker writes require RPCs');
select tests.ok(not has_function_privilege('anon','public.rehearsal_schedule_save(uuid,int,bool,bool)','execute')
  and not has_function_privilege('authenticated','public.rehearsal_claim(uuid,uuid)','execute')
  and not has_function_privilege('authenticated','public.rehearsal_finish(uuid,uuid,jsonb,text)','execute')
  and not has_function_privilege('service_role','public.rehearsal_gate(uuid,uuid)','execute'),
  'private gate and worker-only RPCs');
select tests.claims('dir');
set local role authenticated;
select tests.put('daily',public.create_project('Rehearsal'));
select tests.ok(not exists(select 1 from public.rehearsal_schedules where project_id = tests.v('daily')),
  'new films are not enrolled');
select tests.throws($q$select public.rehearsal_schedule_save(tests.v('daily'),1,true,false)$q$,
  'PT409','cannot recreate a missing schedule from a stale form');
select tests.throws($q$select public.rehearsal_schedule_save(tests.v('daily'),0,null,false)$q$,
  '22023','null setting rejected');
select tests.ok(public.rehearsal_schedule_save(tests.v('daily'),0,true,false) = 1,'director opts in');
select tests.put('generation',(select generation from public.rehearsal_schedules where project_id = tests.v('daily')));
select tests.throws($q$select public.rehearsal_schedule_save(tests.v('daily'),0,false,false)$q$,
  'PT409','stale schedule change rejected');
select tests.throws($q$select public.rehearsal_claim(tests.v('daily'),tests.v('generation'))$q$,
  '42501','directors cannot mint a worker lease');
reset role;
insert into public.project_members(project_id,user_id,project_role,access_level,accepted_at)
  values(tests.v('daily'),tests.v('committer'),'collaborator','commit',now());
set local role service_role;

do $$
declare
  p uuid := tests.v('daily'); g uuid := tests.v('generation');
  job jsonb; run uuid; token uuid;
begin
  perform tests.ok(public.rehearsal_claim(p,gen_random_uuid()) is null,'wrong generation skipped');
  perform tests.ok(public.rehearsal_claim(tests.v('B'),g) is null,'cross project skipped');
  job := public.rehearsal_claim(p,g);
  run := (job->>'id')::uuid; token := (job->>'lease')::uuid;
  perform tests.put('daily_first',run);
  perform tests.ok(run is not null and token is not null and job->>'opening' = '1' and job->>'day' = '1'
    and job->>'beat_version' = '0' and job->>'parent_id' is null
    and (job->>'run_date')::date = (clock_timestamp() at time zone 'UTC')::date,'first slot uses database UTC');
  perform tests.ok(public.rehearsal_claim(p,g) is null,'overlapping job skipped');
  perform tests.ok(not public.rehearsal_finish(run,gen_random_uuid(),'{"v":1}',null),'wrong lease rejected');
  perform tests.ok(not public.rehearsal_finish(run,token,'{"v":1,"lessons":[1]}','private provider failure'),
    'failure cannot save partial lessons');
  perform tests.ok((select status='failed' and result is null and error not like '%provider%' and lease is null
    from public.rehearsal_runs where id=run),'failure message is safe and lease is released');
  job := public.rehearsal_claim(p,g);
  perform tests.ok((job->>'id')::uuid = run and (job->>'lease')::uuid <> token and job->>'day'='1',
    'retry uses same row and day with a fresh lease');
  perform tests.ok(not public.rehearsal_finish(run,token,'{"v":1}',null),'superseded worker rejected');
  perform tests.ok(not public.rehearsal_finish(run,(job->>'lease')::uuid,'{}',null),'missing payload version rejected');
  job := public.rehearsal_claim(p,g);
  token := (job->>'lease')::uuid;
  perform tests.ok(public.rehearsal_finish(run,token,'{"v":1,"lessons":["first"]}',null),'success');
  perform tests.ok(not public.rehearsal_finish(run,token,'{"v":1}',null),'completed row immutable');
  perform tests.ok(public.rehearsal_claim(p,g) is null,'only one success per UTC date');
  perform tests.ok(not exists(select from public.sim_settings where project_id = p)
    and not exists(select from public.sim_runs where project_id = p)
    and not exists(select from public.sim_state_changes where project_id = p),'no film clock, proposals or scores');
end $$;

reset role;
set local role authenticated;
select tests.ok((select result->'lessons'->>0 = 'first' from public.rehearsal_runs where id=tests.v('daily_first')),
  'director sees the completed result');
select tests.claims('committer');
select tests.ok(not exists(select id from public.rehearsal_runs where project_id=tests.v('daily'))
  and not exists(select from public.rehearsal_schedules where project_id=tests.v('daily')),
  'commit access without director rights cannot read');
select tests.throws($q$select public.rehearsal_schedule_save(tests.v('daily'),1,false,true)$q$,
  '42501','commit access cannot change scheduling');
select tests.claims('outsider');
select tests.ok(not exists(select id from public.rehearsal_runs where project_id=tests.v('daily')),
  'outsider cannot read lessons');
select tests.throws($q$select public.rehearsal_schedule_save(tests.v('daily'),1,true,true)$q$,
  'PT404','outsider cannot change scheduling');
reset role;
select tests.claims('dir');

-- Rewind only the local fixtures to simulate a second UTC slot.
update public.rehearsal_runs set run_date=run_date-1 where id=tests.v('daily_first');
set local role service_role;
select tests.put('second',(public.rehearsal_claim(tests.v('daily'),tests.v('generation'))->>'id')::uuid);
select tests.ok((select parent_id=tests.v('daily_first') and day=2 and opening=1
  from public.rehearsal_runs where id=tests.v('second')),'tomorrow starts after completed private day');
select tests.put('old',(select lease from public.rehearsal_runs where id=tests.v('second')));
reset role;
update public.rehearsal_runs set started_at=clock_timestamp()-interval '11 minutes' where id=tests.v('second');
set local role service_role;
select tests.put('new',(public.rehearsal_claim(tests.v('daily'),tests.v('generation'))->>'lease')::uuid);
select tests.ok(tests.v('new')<>tests.v('old') and not public.rehearsal_finish(tests.v('second'),tests.v('old'),'{"v":1}',null),
  'expired attempt reclaimed without accepting old output');

reset role;
set local role authenticated;
select tests.put('daily_actor', public.create_entity(tests.v('daily'),'character','Tester','{}'));
select public.set_character_role(tests.v('daily_actor'),'supporting');
select public.rehearsal_change_beat(tests.v('daily'),1,0,jsonb_build_object('id',gen_random_uuid(),'day',2,
  'actors',jsonb_build_array(tests.v('daily_actor')),'basis','fiction','origin','director','intensity',1,'text','Call'),null);
reset role;
set local role service_role;
select tests.ok(not public.rehearsal_finish(tests.v('second'),tests.v('new'),'{"v":1}',null),
  'director edits invalidate pending output');
select tests.ok(public.rehearsal_claim(tests.v('daily'),tests.v('generation'))->>'beat_version'='1',
  'reclaimed slot follows current event version');
select tests.put('token',(select lease from public.rehearsal_runs where id=tests.v('second')));
reset role;
set local role authenticated;
select public.sim_day_close(tests.v('daily'),1);
reset role;
set local role service_role;
select tests.ok(not public.rehearsal_finish(tests.v('second'),tests.v('token'),'{"v":1}',null),
  'moving the film day rejects the pending result');
reset role;
update public.sim_settings set clock_day=4,paused=true where project_id=tests.v('daily');
set local role service_role;
select tests.ok(public.rehearsal_claim(tests.v('daily'),tests.v('generation')) is null,'paused film skipped');
reset role;
update public.sim_settings set paused=false where project_id=tests.v('daily');
set local role service_role;
select tests.ok(public.rehearsal_claim(tests.v('daily'),tests.v('generation'))->>'day'='5',
  'canonical opening takes precedence when ahead of the private clock');
select tests.put('token',(select lease from public.rehearsal_runs where id=tests.v('second')));
reset role;
update public.project_members set can_approve_creative=false where project_id=tests.v('daily') and user_id=tests.v('dir');
set local role service_role;
select tests.ok(not public.rehearsal_finish(tests.v('second'),tests.v('token'),'{"v":1}',null)
  and public.rehearsal_claim(tests.v('daily'),tests.v('generation')) is null,
  'lost director approval blocks finishing and claiming');
reset role;
update public.project_members set can_approve_creative=true where project_id=tests.v('daily') and user_id=tests.v('dir');
set local role service_role;
select tests.put('token',(public.rehearsal_claim(tests.v('daily'),tests.v('generation'))->>'lease')::uuid);
reset role;
set local role authenticated;
select tests.ok(public.rehearsal_schedule_save(tests.v('daily'),1,false,false)=2,'disable');
reset role;
set local role service_role;
select tests.ok(not public.rehearsal_finish(tests.v('second'),tests.v('token'),'{"v":1}',null)
  and public.rehearsal_claim(tests.v('daily'),tests.v('generation')) is null,
  'disabled schedule cannot save or claim');
reset role;
set local role authenticated;
select tests.ok(public.rehearsal_schedule_save(tests.v('daily'),2,true,true)=3,'explicit restart');
select tests.put('generation2',(select generation from public.rehearsal_schedules where project_id=tests.v('daily')));
reset role;
set local role service_role;
select tests.ok(tests.v('generation2')<>tests.v('generation')
  and public.rehearsal_claim(tests.v('daily'),tests.v('generation')) is null,'old generation cannot run');
select tests.put('restart',(public.rehearsal_claim(tests.v('daily'),tests.v('generation2'))->>'id')::uuid);
select tests.ok((select parent_id is null and day=5 and opening=5 from public.rehearsal_runs where id=tests.v('restart'))
  and (select count(*)=3 from public.rehearsal_runs where project_id=tests.v('daily')),
  'reset preserves history, starts with no inherited lessons');
reset role;
update public.rehearsal_runs set run_date=run_date-1 where id=tests.v('restart');
set local role service_role;
select tests.ok(public.rehearsal_claim(tests.v('daily'),tests.v('generation2'))->>'day'='5',
  'expired run cannot seed the following day');
select tests.ok((select status='failed' and finished_at is not null and result is null
  from public.rehearsal_runs where id=tests.v('restart')),'earlier stale run remains visible');
reset role;
select n,passed,label,detail from tests.results order by n;
do $$ begin
  if exists (select 1 from tests.results where not passed) then raise exception 'Daily rehearsal tests failed'; end if;
end $$;
rollback;
