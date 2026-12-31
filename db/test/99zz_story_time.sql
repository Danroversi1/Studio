-- Disposable, in-transaction fixtures only. No schedule, model, or rehearsal.
\set ON_ERROR_STOP 1
reset role;
begin;
delete from tests.results;
do $$
declare
  who text;
  rpc text := 'public.story_time_as_of(uuid,text,int,int,uuid,int,timestamptz)';
begin
  foreach who in array array['anon','authenticated','service_role'] loop
    perform tests.ok(not has_table_privilege(who,'public.story_time_log',
      'select,insert,update,delete,references,truncate,trigger'),who||' cannot access the raw ledger');
    perform tests.ok(has_function_privilege(who,rpc,'execute')=(who='authenticated'),
      who||' scoped read grant');
    perform tests.ok(not has_function_privilege(who,'public.story_time_capture_approval()','execute')
      and not has_function_privilege(who,'public.story_time_guard()','execute')
      and not has_function_privilege(who,'public.story_time_observations(public.rehearsal_runs)','execute')
      and not has_function_privilege(who,'public.story_time_capture_observations()','execute'),
      who||' cannot invoke internals');
  end loop;
end $$;

select tests.claims('dir');
set local role authenticated;
select tests.put('st',public.create_project('Time fixture'));
select tests.put('st_other',public.create_project('Other history'));
select tests.put('st_a',public.create_entity(tests.v('st'),'character','First','{}'));
select tests.put('st_b',public.create_entity(tests.v('st'),'character','Second','{}'));
select tests.put('st_c',public.create_entity(tests.v('st_other'),'character','Third','{}'));
select tests.put('st_fact',gen_random_uuid());
select tests.put('st_event',gen_random_uuid());
select tests.ok(public.story_time_as_of(tests.v('st'),'canon',1)->>'revision'='0','empty history has a zero watermark');
reset role;

-- No inference of knowledge from a character listed in an existing version.
insert into public.sim_events(id,project_id,day) values(tests.v('st_event'),tests.v('st'),2);
insert into public.sim_event_versions(event_id,project_id,version,data,author)
values(tests.v('st_event'),tests.v('st'),1,jsonb_build_object(
  'title','Public reading','rationale','private detail','characters',jsonb_build_array(
    jsonb_build_object('character_id',tests.v('st_a')))),'director');
select tests.ok(public.story_time_as_of(tests.v('st'),'canon',2)->'facts'='[]'::jsonb,'proposal is never evidence');
update public.sim_events set status='approved',approved_version=1 where id=tests.v('st_event');
update public.sim_events set status='approved' where id=tests.v('st_event');
select tests.ok(public.story_time_as_of(tests.v('st'),'canon',2,9)->'facts'='[]'::jsonb,
  'an event without trusted beat order is held until end of day');
select tests.ok((select jsonb_array_length(s->'facts')=1 and s#>>'{facts,0,source}'='approved'
  and s#>>'{facts,0,text}'='Public reading' and position('private detail' in s::text)=0
  and s#>'{facts,0,receipts}'='[]'::jsonb
  from (select public.story_time_as_of(tests.v('st'),'canon',2) s) p),
  'canonical history includes one approved title, no private details or invented witnesses');
select tests.ok(public.story_time_as_of(tests.v('st'),'canon',2,p_reader=>tests.v('st_a'))->'facts'='[]'::jsonb,
  'a character affected by a change did not necessarily observe it');
select tests.throws($q$insert into public.story_time_log(project_id,branch,day,beat,kind,fact_id,source,source_ref,body)
  values(tests.v('st'),'canon',2,2147483647,'fact',gen_random_uuid(),'approved','unverified','Injected')$q$,
  '22023','no invented approval');
select tests.throws($q$insert into public.story_time_log(project_id,branch,day,beat,kind,fact_id,source,source_ref,body)
  values(tests.v('st'),'canon',2,3,'fact',gen_random_uuid(),'assumption','test','Injected')$q$,
  '23514','counterfactual cannot become canon');
select tests.throws($q$insert into public.story_time_log(project_id,branch,day,beat,kind,fact_id,source,source_ref,body)
  values(tests.v('st'),'alternate',2,3,'fact',gen_random_uuid(),'emerged','unverified','Injected')$q$,
  '22023','emerged action needs a completed source run');
select tests.throws($q$insert into public.story_time_log(project_id,branch,day,beat,kind,fact_id,source,source_ref,body)
  values(tests.v('st'),'alternate',2,3,'fact',gen_random_uuid(),'documented','no-url','Injected')$q$,
  '23514','documented evidence needs a citation');

insert into public.story_time_log(project_id,branch,revision,recorded_at,day,beat,kind,fact_id,source,source_ref,body)
  values(tests.v('st'),'alternate',77,'2000-01-01',7,2,'fact',tests.v('st_fact'),'assumption','registration-A','One report');
select tests.ok((select revision=1 and recorded_at>=transaction_timestamp() from public.story_time_log
  where project_id=tests.v('st') and branch='alternate'),'server assigns revision and record time');
select tests.throws($q$insert into public.story_time_log(project_id,branch,day,beat,kind,fact_id,reader_id)
  values(tests.v('st'),'alternate',7,1,'receipt',tests.v('st_fact'),tests.v('st_a'))$q$,
  '22023','no receipt before the fact');
select tests.throws($q$insert into public.story_time_log(project_id,branch,day,beat,kind,fact_id,reader_id)
  values(tests.v('st'),'canon',7,3,'receipt',tests.v('st_fact'),tests.v('st_a'))$q$,
  '22023','no receipt from another branch');
select tests.throws($q$insert into public.story_time_log(project_id,branch,day,beat,kind,fact_id,reader_id)
  values(tests.v('st'),'alternate',7,3,'receipt',tests.v('st_fact'),tests.v('st_c'))$q$,
  '22023','no foreign character receipt');
insert into public.story_time_log(project_id,branch,day,beat,kind,fact_id,reader_id)
  values(tests.v('st'),'alternate',7,3,'receipt',tests.v('st_fact'),tests.v('st_a')),
        (tests.v('st'),'alternate',9,1,'receipt',tests.v('st_fact'),tests.v('st_b'));
select tests.throws($q$insert into public.story_time_log(project_id,branch,day,beat,kind,fact_id,reader_id,channel,allowed)
  values(tests.v('st'),'alternate',8,0,'permission',tests.v('st_fact'),tests.v('st_b'),'air',true)$q$,
  '22023','clearance cannot precede that speaker receiving the fact');
insert into public.story_time_log(project_id,branch,day,beat,kind,fact_id,reader_id,channel,allowed)
  values(tests.v('st'),'alternate',8,1,'permission',tests.v('st_fact'),tests.v('st_a'),'air',true),
        (tests.v('st'),'alternate',8,2,'permission',tests.v('st_fact'),tests.v('st_a'),'air',false);
select tests.throws($q$update public.story_time_log set body='Different' where project_id=tests.v('st')$q$,
  '42501','no in-place rewrite');
select tests.throws($q$delete from public.story_time_log where project_id=tests.v('st')$q$,
  '42501','history preserved');
-- Synthetic table fixtures. Nothing is claimed, scheduled or run.
do $$
declare
  project uuid := tests.v('st');
  first_reader uuid := tests.v('st_a');
  generation_id uuid := gen_random_uuid();
  old_id uuid := gen_random_uuid();
  new_id uuid;
  record_date date := date '2020-01-01';
  sample jsonb;
  day_one jsonb;
  receipt jsonb;
  branch_key text;
  test_case text;
begin
  day_one := jsonb_build_object('actor',first_reader,'day',1,'dispatch',
    jsonb_build_object('request','r','kind','audit','why','do not copy'));
  receipt := jsonb_build_object('actor',first_reader,'day',2,'actionDay',1,'request','r','kind','checked',
    'text','Yesterday I used my time to check the test conditions privately.',
    'id','["exchange","'||first_reader||'","r",1,"checked"]');
  insert into public.rehearsal_runs(id,project_id,generation,run_date,opening,day,beat_version,
    status,started_at,finished_at,result)
    values(old_id,project,generation_id,'2020-01-01',1,1,0,'complete',now(),now(),
      jsonb_build_object('v',1,'id',old_id,'project',project,'generation',generation_id,
         'day',1,'seed',jsonb_build_object('day',1,'actors',jsonb_build_array(jsonb_build_object('id',first_reader))),
         'run',jsonb_build_object('steps',jsonb_build_array(day_one))));
  perform tests.ok(not exists(select from public.story_time_log where branch='run:'||old_id),
    'older private records are never backfilled');
  foreach test_case in array array['valid','other recipient','wrong day','reset','broken','foreign run','missing action'] loop
    new_id := gen_random_uuid();
    record_date := record_date+1;
    branch_key := 'run:'||new_id;
    insert into public.rehearsal_runs(id,project_id,generation,run_date,opening,day,beat_version,
      status,started_at,lease,parent_id)
      values(new_id,project,generation_id,record_date,1,2,0,'running',now(),gen_random_uuid(),old_id);
    sample := jsonb_build_object('v',1,'id',new_id,'day',2,'opening',1,'runDate',record_date,
      'project',project,'generation',generation_id,
      'seed',jsonb_build_object('day',1,'actors',jsonb_build_array(jsonb_build_object('id',first_reader))),
      'run',jsonb_build_object('steps',jsonb_build_array(day_one,
        jsonb_build_object('actor',first_reader,'day',2,'observations',jsonb_build_array(receipt)))));
    sample := case test_case
      when 'other recipient' then jsonb_set(sample,'{run,steps,1,observations,0,actor}',to_jsonb(tests.v('st_b')))
      when 'wrong day' then jsonb_set(sample,'{run,steps,1,observations,0,day}','3')
      when 'reset' then jsonb_set(sample,'{seed,day}','2')
      when 'broken' then jsonb_set(sample,'{run,steps,1,observations}','{}')
      when 'foreign run' then jsonb_set(sample,'{id}',to_jsonb(old_id))
      when 'missing action' then jsonb_set(sample,'{run,steps,0,dispatch,request}','"unmatched"')
      else sample end;
    update public.rehearsal_runs set status='complete',lease=null,finished_at=now(),result=sample where id=new_id;
    if test_case='valid' then
      perform tests.put('st_run',new_id);
      perform tests.ok((select count(*)=2 from public.story_time_log where branch=branch_key)
         and (select count(*)=1 from public.story_time_log where branch=branch_key and reader_id=first_reader),
        'one confirmed private observation produces one fact and one matching receipt');
    else
      perform tests.ok(not exists(select from public.story_time_log where branch=branch_key)
        and exists(select from public.rehearsal_runs where id=new_id and status='complete'),
        'no projection and no lost completion for '||test_case);
    end if;
  end loop;
end $$;
set local role authenticated;
select tests.ok((select s#>>'{facts,0,source}'='emerged' and s#>>'{facts,0,receipts,0,reader}'=tests.v('st_a')::text
  and s#>>'{facts,0,sourceRef}'='rehearsal_runs/'||tests.v('st_run')||'/run/steps/1/observations/0'
  and s#>'{facts,0,receipts,0,permissions}'='[]'::jsonb and position('do not copy' in s::text)=0
  from (select public.story_time_as_of(tests.v('st'),'run:'||tests.v('st_run'),2,p_reader=>tests.v('st_a')) s) r),
  'private projection grants no permission and includes only the observation');
select tests.ok(public.story_time_as_of(tests.v('st'),'run:'||tests.v('st_run'),2,p_reader=>tests.v('st_b'))->'facts'='[]'::jsonb
  and public.story_time_as_of(tests.v('st'),'run:'||tests.v('st_run'),1,p_reader=>tests.v('st_a'))->'facts'='[]'::jsonb,
  'observation unavailable to another reader or on the previous day');
reset role;
insert into public.project_members(project_id,user_id,project_role,access_level,accepted_at)
  values(tests.v('st'),tests.v('committer'),'collaborator','commit',now());

set local role authenticated;
select tests.ok(public.story_time_as_of(tests.v('st'),'alternate',7,2,tests.v('st_a'))->'facts'='[]'::jsonb
  and public.story_time_as_of(tests.v('st'),'alternate',7,3,tests.v('st_a'))#>>'{facts,0,text}'='One report',
  'reader sees only observations that have happened by this beat');
select tests.ok(public.story_time_as_of(tests.v('st'),'alternate',8,1,tests.v('st_a'))#>>
    '{facts,0,receipts,0,permissions,0,allowed}'='true'
  and public.story_time_as_of(tests.v('st'),'alternate',8,2,tests.v('st_a'))#>>
    '{facts,0,receipts,0,permissions,0,allowed}'='false'
  and public.story_time_as_of(tests.v('st'),'alternate',8,2,tests.v('st_a'),4)#>>
    '{facts,0,receipts,0,permissions,0,allowed}'='true','permissions track story beat and pinned revision');
select tests.ok(public.story_time_as_of(tests.v('st'),'alternate',8,2,tests.v('st_a'),null,'2000-01-01')->'facts'='[]'::jsonb,
  'a later archive cannot rewrite a point-in-time read');
select tests.ok(jsonb_array_length(public.story_time_as_of(tests.v('st'),'alternate',9)#>'{facts,0,receipts}')=2
  and jsonb_array_length(public.story_time_as_of(tests.v('st'),'alternate',9,p_reader=>tests.v('st_b'))#>
    '{facts,0,receipts}')=1
  and public.story_time_as_of(tests.v('st'),'alternate',9,p_reader=>tests.v('st_b'))#>
    '{facts,0,receipts,0,permissions}'='[]'::jsonb,'reader cannot access a colleague’s grants or receipts');
select tests.throws($q$select public.story_time_as_of(tests.v('st'),'alternate',9,p_reader=>tests.v('st_c'))$q$,
  '22023','no foreign reader');
select tests.claims('committer');
select tests.throws($q$select public.story_time_as_of(tests.v('st'),'alternate',9)$q$,
  '42501','creative authority required');
select tests.claims('outsider');
select tests.throws($q$select public.story_time_as_of(tests.v('st'),'canon',9)$q$,
  'PT404','film membership required');
reset role;
select n,passed,label,detail from tests.results order by n;
do $$ begin
  if exists(select from tests.results where not passed) then raise exception 'Story time tests failed'; end if;
end $$;
rollback;
