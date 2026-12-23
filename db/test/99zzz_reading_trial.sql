-- Local PostgreSQL fixtures only. All changes, including the simulated clock,
-- roll back. No external worker, provider or application endpoint is involved.
\set ON_ERROR_STOP 1
reset role;
begin;
delete from tests.results;

do $$
declare
  who text;
begin
  foreach who in array array['anon','authenticated','service_role'] loop
    perform tests.ok(not has_function_privilege(who,
      'public.provision_reading_trial(uuid,uuid,integer,uuid,uuid,uuid,integer,integer)','execute')
      and not has_function_privilege(who,'public.reading_trial_day(date,timestamptz)','execute')
      and not has_table_privilege(who,'public.rehearsal_reading_trials',
        'select,insert,update,delete,truncate,references,trigger')
      and not has_table_privilege(who,'public.character_reasoning_limits','insert,update,delete')
      and not has_table_privilege(who,'public.rehearsal_reading_permissions','insert,update,delete'),
      who||' cannot provision, inspect or extend a trial');
    perform tests.ok(has_function_privilege(who,'public.rehearsal_reading_window(uuid)','execute')
      =(who='authenticated'),who||' has the intended date window access');
    perform tests.ok(has_function_privilege(who,'public.rehearsal_claim_scheduled(uuid,uuid)','execute')
      =(who='service_role'),who||' has the intended scheduled claim access');
    perform tests.ok(not exists(
      select from unnest(array[
        'public.rehearsal_claim_slot(uuid,uuid)',
        'public.reserve_rehearsal_side(uuid,uuid,text,int,uuid,uuid,int,int)',
        'public.rehearsal_reading_setup(uuid)',
        'public.character_reasoning_budget_ready(uuid,int,date)',
        'public.character_reasoning_eligible(uuid,int,date)',
        'public.finish_reading_trial()',
        'public.guard_reading_trial_change()',
        'public.close_reading_trial(public.rehearsal_reading_trials)',
        'public.reading_trial_frames(public.rehearsal_reading_trials)'
      ]) as helpers(signature) where has_function_privilege(who,signature,'execute')),
      who||' cannot use an internal helper to bypass trial checks');
  end loop;
end $$;

-- Both DST changes occur within these weeks. The UTC offset must follow the
-- local date, including on the morning of the change itself.
select tests.ok(bool_and(
  public.reading_trial_day(first_date,((first_date+i)+time '03:59:59') at time zone 'America/New_York')=0
  and public.reading_trial_day(first_date,((first_date+i)+time '04:00') at time zone 'America/New_York')=i+1
  and public.reading_trial_day(first_date,((first_date+i)+time '11:59:59') at time zone 'America/New_York')=i+1
  and public.reading_trial_day(first_date,((first_date+i)+time '12:00') at time zone 'America/New_York')
    =case when i=6 then 8 else 0 end
  ) is true,'seven New York morning windows, both DST transitions and exclusive noon cutoffs')
from (values (date '2027-03-12'),(date '2027-11-05')) as weeks(first_date)
cross join generate_series(0,6) as days(i);
select tests.ok(public.reading_trial_day('2026-12-24','2026-12-23 10:17+00')=0
  and public.reading_trial_day('2026-12-24','2026-12-31 10:17+00')=8,
  'no early start or eighth morning');

select tests.claims('dir');
set local role authenticated;
do $$
declare
  p uuid:=public.create_project('Local seven-morning test');
  a uuid:=public.create_entity(p,'character','Guide','{"summary":"Guide"}');
  b uuid:=public.create_entity(p,'character','Visitor','{"summary":"Visitor"}');
  c uuid:=public.create_entity(p,'character','Neighbor','{"summary":"Neighbor"}');
  person uuid;
  tone text;
  ruleset jsonb;
  notes jsonb;
  r uuid;
  facts jsonb:='{"hubWork":"Private first workplace","otherWork":"Private second workplace",
    "standing":"Private authority","exchange":"Private exchange","hubReading":"Hidden first","otherReading":"Hidden second"}';
  policy jsonb:='{"hub":{"rule":1,"behavior":"recheck","knowledge":"knows","outlook":"guarded"},
    "other":{"rule":2,"behavior":"share","knowledge":"unknown","outlook":"open"}}';
begin
  perform tests.put('rt-p',p);
  perform tests.put('rt-a',a);
  perform tests.put('rt-b',b);
  perform tests.put('rt-c',c);
  foreach person in array array[a,b,c] loop
    tone := case person when a then 'First' when b then 'Second' else 'Third' end;
    ruleset := jsonb_build_array(tone,'Inspect a promise','Check the calendar','Listen closely','Wait for a signal');
    notes := jsonb_build_object('knows',tone||' fact','suspects',tone||' suspicion',
      'unknown','Unknown note','conceals','Hidden note','misbeliefs','Correction');
    perform public.set_character_role(person,'supporting');
    perform public.character_profile_save(p,person,null,'{"backstory":"From the city"}');
    perform public.character_rules_save(p,person,0,1,1,ruleset,notes,false);
    perform public.character_rules_save(p,person,1,1,1,ruleset,notes,true);
  end loop;
  r:=public.concern_approve(p,b,1,'open','Test',50,p_kind=>'Aspiration',
    p_title=>'Check the map',p_settle_when=>'Agreement',p_fade=>0);
  perform tests.put('rt-root',r);
  perform public.relationship_frame_save(p,'research',0,a,b,2,2,r,facts,policy,false);
  perform public.relationship_frame_save(p,'research',1,a,b,2,2,r,facts,policy,true);
  r:=public.concern_approve(p,c,1,'open','Home',60,p_kind=>'Fear',
    p_title=>'Late again',p_settle_when=>'Arrive on time',p_fade=>0);
  policy:='{"hub":{"rule":2,"behavior":"defer","knowledge":"unknown","outlook":"strained"},
    "other":{"rule":4,"behavior":"pursue","knowledge":"knows","outlook":"open"}}';
  perform public.relationship_frame_save(p,'home',0,a,c,2,2,r,facts,policy,false);
  perform public.relationship_frame_save(p,'home',1,a,c,2,2,r,facts,policy,true);
end $$;
reset role;
select set_config('request.jwt.claims','{}',true);
select tests.put('rt-prev',gen_random_uuid()),tests.put('rt-old',gen_random_uuid());
insert into public.rehearsal_schedules(project_id,enabled,generation,version,enabled_by)
  values(tests.v('rt-p'),false,tests.v('rt-prev'),2,tests.v('dir'));

create function tests.provision_trial(previous uuid default tests.v('rt-prev'),ver int default 2,
  peer uuid default tests.v('rt-b'),research int default 2,home int default 2)
returns uuid language sql volatile as $$
  select public.provision_reading_trial(tests.v('rt-p'),previous,ver,tests.v('rt-a'),peer,tests.v('rt-c'),research,home)
$$;
select tests.throws('select tests.provision_trial()','PT409','no completed baseline');
insert into public.rehearsal_runs(id,project_id,generation,run_date,day,opening,beat_version,status,started_at,finished_at,result)
  values(tests.v('rt-old'),tests.v('rt-p'),tests.v('rt-prev'),(clock_timestamp() at time zone 'America/New_York')::date-1,
    1,1,0,'complete',now()-interval '1 day',now()-interval '1 day','{"v":1,"seed":{}}');

select tests.throws('select tests.provision_trial(gen_random_uuid())','PT409','wrong baseline generation');
select tests.throws('select tests.provision_trial(ver=>1)','PT409','stale version');
select tests.throws('select tests.provision_trial(peer=>gen_random_uuid())','PT409','wrong cast');
select tests.throws('select tests.provision_trial(research=>1)','PT409','draft research revision');
select tests.throws('select tests.provision_trial(home=>1)','PT409','draft home revision');
update public.rehearsal_schedules set enabled=true where project_id=tests.v('rt-p');
select tests.throws('select tests.provision_trial()','PT409','already enabled');
update public.rehearsal_schedules set enabled=false where project_id=tests.v('rt-p');
update public.project_members set can_approve_creative=false where project_id=tests.v('rt-p') and user_id=tests.v('dir');
select tests.throws('select tests.provision_trial()','42501','director authority revoked');
update public.project_members set can_approve_creative=true where project_id=tests.v('rt-p') and user_id=tests.v('dir');
update public.sim_settings set paused=true where project_id=tests.v('rt-p');
select tests.throws('select tests.provision_trial()','PT409','paused project');
update public.sim_settings set paused=false where project_id=tests.v('rt-p');
update public.character_concerns set withdrawn_at=now(),withdrawn_by=tests.v('dir'),withdrawal_reason='Local check' where id=tests.v('rt-root');
select tests.throws('select tests.provision_trial()','PT409','withdrawn concern');
update public.character_concerns set withdrawn_at=null,withdrawn_by=null,withdrawal_reason=null where id=tests.v('rt-root');
insert into public.character_reasoning_limits(project_id,daily_limit_cents) values(tests.v('rt-p'),1);
select tests.throws('select tests.provision_trial()','PT409','cannot replace manual allowance');
delete from public.character_reasoning_limits where project_id=tests.v('rt-p');
insert into public.rehearsal_runs(project_id,generation,run_date,day,opening,beat_version,status,started_at,lease)
  values(tests.v('rt-p'),gen_random_uuid(),now()::date,1,1,0,'running',clock_timestamp(),gen_random_uuid());
select tests.throws('select tests.provision_trial()','PT409','other generation has a live lease');
delete from public.rehearsal_runs where project_id=tests.v('rt-p') and status='running';

select tests.put('rt-gen',tests.provision_trial());
select tests.ok(exists(
  select from public.rehearsal_schedules s
  join public.rehearsal_reading_trials t using(project_id,generation)
  join public.character_reasoning_limits l using(project_id)
  join public.rehearsal_reading_permissions a using(project_id,generation,schedule_version,director_id)
  where s.project_id=tests.v('rt-p') and s.enabled and s.version=3 and t.schedule_version=s.version
    and s.generation=tests.v('rt-gen') and s.generation<>tests.v('rt-prev')
    and t.first_date=(clock_timestamp() at time zone 'America/New_York')::date+1
    and t.research_revision=2 and t.home_revision=2
    and s.enabled_by=tests.v('dir') and t.director_id=s.enabled_by
    and l.trial_generation=t.generation and l.daily_limit_cents=4 and l.reserved_cents=0),
  'one new generation, same director, next New York date, two approvals and four cents');
select tests.throws('select tests.provision_trial()','PT409','replayed provisioning cannot restart a trial');

select tests.claims('dir');
set local role authenticated;
select tests.ok(public.rehearsal_reading_status(tests.v('rt-p'))='trial_pending','pending before first morning');
select tests.ok(public.rehearsal_reading_window(tests.v('rt-p'))=jsonb_build_object(
    'first_date',(clock_timestamp() at time zone 'America/New_York')::date+1,
    'last_date',(clock_timestamp() at time zone 'America/New_York')::date+7,'version',3),
  'director sees only inclusive trial dates and version');
select tests.claims('outsider');
select tests.ok(public.rehearsal_reading_window(tests.v('rt-p')) is null
  and public.rehearsal_reading_window(gen_random_uuid()) is null,
  'unrelated users cannot distinguish a trial from an unknown project');
reset role;
select set_config('request.jwt.claims','{}',true);
set local role service_role;
select tests.ok(public.rehearsal_claim_scheduled(tests.v('rt-p'),tests.v('rt-gen')) is null,'no claim before first morning');
reset role;

-- Simulate 05:17 New York on the worker's actual UTC slot. Keep the original
-- day calculation, worker lease, budget accounting and UTC validation intact.
alter function public.reading_trial_day(date,timestamptz) rename to reading_trial_day_actual;
create function public.reading_trial_day(p_first date,p_at timestamptz)
returns integer language sql stable set search_path='' as $$
  select public.reading_trial_day_actual(p_first,
    ((p_at at time zone 'UTC')::date +
      case when current_setting('tests.late',true)='true' then time '12:00' else time '05:17' end)
      at time zone 'America/New_York')
$$;
revoke all on function public.reading_trial_day(date,timestamptz) from public,anon,authenticated,service_role;
update public.rehearsal_reading_trials set first_date=(clock_timestamp() at time zone 'UTC')::date
  where project_id=tests.v('rt-p');

select tests.claims('dir');
set local role authenticated;
select tests.ok(public.rehearsal_reading_status(tests.v('rt-p'))='ready','first morning is eligible');
select tests.ok(not public.character_reasoning_available(tests.v('rt-p'),1)
  and not public.reserve_character_reasoning(tests.v('rt-p'),1),
  'even a director cannot spend a trial allowance manually');
reset role;
select set_config('request.jwt.claims','{}',true);

create function tests.trial_side(actor text default 'rt-a',partner text default 'rt-b',kind text default 'research')
returns jsonb language sql volatile as $$
  select public.reserve_rehearsal_reading(tests.v('rt-run'),tests.v('rt-lease'),kind,2,
    tests.v(actor),tests.v(partner),2,2)
$$;
update public.rehearsal_schedules set version=4 where project_id=tests.v('rt-p');
select tests.ok(public.rehearsal_claim_scheduled(tests.v('rt-p'),tests.v('rt-gen')) is null,'changed version cannot claim');
update public.rehearsal_schedules set version=3 where project_id=tests.v('rt-p');
update public.rehearsal_reading_trials set home_revision=1 where project_id=tests.v('rt-p');
select tests.ok(public.rehearsal_claim_scheduled(tests.v('rt-p'),tests.v('rt-gen')) is null,'changed approval cannot claim');
update public.rehearsal_reading_trials set home_revision=2 where project_id=tests.v('rt-p');
set local role service_role;
select tests.ok(public.rehearsal_claim(tests.v('rt-p'),tests.v('rt-gen')) is null,
  'a manual request cannot consume an eligible trial slot');
select tests.ok(public.rehearsal_claim_scheduled(tests.v('rt-p'),tests.v('rt-prev')) is null,'old generation cannot claim');
do $$
declare
  job jsonb:=public.rehearsal_claim_scheduled(tests.v('rt-p'),tests.v('rt-gen'));
begin
  perform tests.put('rt-run',(job->>'id')::uuid);
  perform tests.put('rt-lease',(job->>'lease')::uuid);
  perform tests.ok(job->>'day'='1' and job->>'parent_id' is null,'fresh opening without a baseline parent');
end $$;
reset role;

-- A lease alone must never be sufficient to authorize an interpretation.
update public.rehearsal_reading_trials set first_date=first_date+1 where project_id=tests.v('rt-p');
select tests.ok(tests.trial_side() is null,'reservation before the first morning denied');
update public.rehearsal_reading_trials set first_date=first_date-1 where project_id=tests.v('rt-p');
update public.rehearsal_runs set generation=tests.v('rt-prev') where id=tests.v('rt-run');
select tests.ok(tests.trial_side() is null,'a job from another generation cannot reserve');
update public.rehearsal_runs set generation=tests.v('rt-gen') where id=tests.v('rt-run');
update public.rehearsal_schedules set version=4 where project_id=tests.v('rt-p');
select tests.ok(tests.trial_side() is null,'a changed schedule cannot spend on this lease');
update public.rehearsal_schedules set version=3 where project_id=tests.v('rt-p');
select tests.ok((select reserved_cents=0 from public.character_reasoning_limits where project_id=tests.v('rt-p')),
  'manual and invalid requests used no allowance');

-- Simulate a change while the underlying reservation is taking locks.
-- A post-check must unwind the attempt, not just suppress its return value.
savepoint after_wait;
create function tests.end_window() returns trigger language plpgsql as $$
begin
  perform set_config('tests.late','true',true);
  return null;
end $$;
create trigger during_reservation after insert on public.rehearsal_reading_attempts
  for each row execute function tests.end_window();
do $$ begin
  if tests.trial_side() is not null then raise exception 'Late reservation returned a payload'; end if;
  if exists(select from public.rehearsal_reading_attempts where run_id=tests.v('rt-run')) or
     exists(select from public.character_reasoning_limits where project_id=tests.v('rt-p') and reserved_cents>0)
    then raise exception 'Late reservation charged the trial'; end if;
end $$;
delete from public.rehearsal_runs where id=tests.v('rt-run');
create trigger during_claim after insert on public.rehearsal_runs
  for each row execute function tests.end_window();
do $$ begin
  if public.rehearsal_claim_scheduled(tests.v('rt-p'),tests.v('rt-gen')) is not null then
    raise exception 'Late claim returned a lease';
  end if;
  if exists(select from public.rehearsal_runs where project_id=tests.v('rt-p') and generation=tests.v('rt-gen'))
    then raise exception 'Late claim took a slot'; end if;
end $$;
rollback to after_wait;

-- Alternate endings share the same active lease. Assertions inside
-- savepoints must fail the script before their results are rolled back.
create function tests.trial_closed() returns boolean language sql stable as $$
  select exists(select from public.rehearsal_schedules where project_id=tests.v('rt-p')
      and generation=tests.v('rt-gen') and not enabled and version=4)
    and not exists(select from public.character_reasoning_limits where project_id=tests.v('rt-p'))
    and not exists(select from public.rehearsal_reading_permissions where project_id=tests.v('rt-p'))
    and exists(select from public.rehearsal_reading_trials where project_id=tests.v('rt-p')
      and generation=tests.v('rt-gen'))
    and exists(select from public.rehearsal_runs where id=tests.v('rt-old') and status='complete'
      and generation=tests.v('rt-prev') and result='{"v":1,"seed":{}}'::jsonb)
$$;

savepoint cancellation;
select tests.claims('dir');
set local role authenticated;
do $$ begin
  begin
    perform public.rehearsal_schedule_save(tests.v('rt-p'),3,true,true);
    raise exception 'A reset replaced a live trial';
  exception when sqlstate 'PT409' then null;
  end;
  perform public.rehearsal_schedule_save(tests.v('rt-p'),3,false,false);
  begin
    perform public.rehearsal_schedule_save(tests.v('rt-p'),4,true,false);
    raise exception 'An ordinary toggle re-enabled the trial';
  exception when sqlstate 'PT409' then null;
  end;
end $$;
reset role;
do $$ begin
  if not tests.trial_closed() then raise exception 'Early cancellation left a trial grant'; end if;
end $$;
set local role authenticated;
do $$ begin
  perform public.rehearsal_schedule_save(tests.v('rt-p'),4,false,true);
  if public.rehearsal_reading_window(tests.v('rt-p')) is not null
    then raise exception 'Fresh start reused a closed window'; end if;
end $$;
reset role;
rollback to cancellation;

savepoint missed;
update public.rehearsal_reading_trials set first_date=(clock_timestamp() at time zone 'America/New_York')::date-7
  where project_id=tests.v('rt-p');
select tests.claims('dir');
set local role authenticated;
do $$ begin
  if public.rehearsal_reading_status(tests.v('rt-p')) is distinct from 'trial_expired' then
    raise exception 'Director cannot see trial expiry';
  end if;
end $$;
reset role;
select set_config('request.jwt.claims','{}',true);
do $$ begin
  if tests.trial_side() is not null then raise exception 'Reservation after expiry'; end if;
  if public.rehearsal_claim_scheduled(tests.v('rt-p'),tests.v('rt-gen')) is not null then
    raise exception 'Expired trial returned a lease';
  end if;
  if not exists(select from public.rehearsal_schedules where project_id=tests.v('rt-p') and enabled)
    or not exists(select from public.rehearsal_runs where id=tests.v('rt-run') and status='running') then
    raise exception 'Expiry interrupted a live lease';
  end if;
  delete from public.rehearsal_runs where id=tests.v('rt-run');
  update public.rehearsal_schedules set version=4 where project_id=tests.v('rt-p');
  if public.rehearsal_claim_scheduled(tests.v('rt-p'),tests.v('rt-gen')) is not null
    then raise exception 'An expired revised schedule received a claim'; end if;
  if not exists(select from public.rehearsal_schedules where project_id=tests.v('rt-p') and enabled and version=4)
    then raise exception 'Expiry changed a revised schedule'; end if;
  update public.rehearsal_schedules set version=3 where project_id=tests.v('rt-p');
  if public.rehearsal_claim_scheduled(tests.v('rt-p'),tests.v('rt-gen')) is not null then
    raise exception 'Claim after missed final morning';
  end if;
  if not tests.trial_closed() or exists(select from public.rehearsal_runs where generation=tests.v('rt-gen')) then
    raise exception 'Missed trial was not closed cleanly';
  end if;
end $$;
rollback to missed;

-- Missed mornings count, even if the trial's first actual job is on date seven.
update public.rehearsal_reading_trials set first_date=first_date-6 where project_id=tests.v('rt-p');
savepoint failed;
set local role service_role;
do $$ begin
  if public.rehearsal_finish(tests.v('rt-run'),tests.v('rt-lease'),null,'synthetic failure') is not false then
    raise exception 'Accepted failed result';
  end if;
end $$;
reset role;
do $$ begin
  if not tests.trial_closed() or not exists(select from public.rehearsal_runs
      where id=tests.v('rt-run') and status='failed') then
    raise exception 'Final failed result did not close the trial or preserve the failure';
  end if;
end $$;
rollback to failed;

set local role service_role;
select tests.ok(tests.trial_side() is not null and tests.trial_side('rt-b','rt-a') is not null
  and tests.trial_side('rt-a','rt-c','home') is not null and tests.trial_side('rt-c','rt-a','home') is not null,
  'four distinct permitted sides on the seventh calendar morning');
reset role;
select tests.ok((select reserved_cents=4 from public.character_reasoning_limits where project_id=tests.v('rt-p')),
  'only four cents reserved');
set local role service_role;
select tests.ok(public.rehearsal_finish(tests.v('rt-run'),tests.v('rt-lease'),'{"v":1}',null),
  'save successful final result');
select tests.ok(public.rehearsal_claim_scheduled(tests.v('rt-p'),tests.v('rt-gen')) is null,'closed trial cannot claim again');
reset role;
select tests.ok(tests.trial_closed()
  and exists(select from public.rehearsal_runs where id=tests.v('rt-run') and status='complete' and result='{"v":1}'::jsonb)
  and (select count(*)=4 from public.rehearsal_reading_attempts where run_id=tests.v('rt-run'))
  and (select clock_day=0 from public.sim_settings where project_id=tests.v('rt-p')),
  'automatic close removes both grants, preserves history and leaves the film clock unchanged');

select tests.claims('dir');
set local role authenticated;
select tests.ok(public.rehearsal_reading_window(tests.v('rt-p'))->>'version'='4'
  and public.rehearsal_reading_status(tests.v('rt-p'))='schedule_off',
  'director sees the closed schedule and its original dates');
reset role;

select n,passed,label,detail from tests.results order by n;
do $$ begin
  if exists(select from tests.results where not passed) then raise exception 'Reading trial tests failed'; end if;
end $$;
rollback;
