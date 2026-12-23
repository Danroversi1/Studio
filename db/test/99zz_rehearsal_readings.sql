-- Disposable fixtures only. The run rows below are inert local test data.
\set ON_ERROR_STOP 1
reset role;
begin;
delete from tests.results;
do $$
declare
  who text;
  rpc text := 'public.reserve_rehearsal_reading(uuid,uuid,text,int,uuid,uuid,int,int)';
begin
  foreach who in array array['anon','authenticated','service_role'] loop
    perform tests.ok(not has_table_privilege(who,'public.rehearsal_reading_permissions',
        'select,insert,update,delete,references,truncate,trigger')
      and not has_table_privilege(who,'public.rehearsal_reading_attempts',
        'select,insert,update,delete,references,truncate,trigger'),who||' has no direct permission or attempt access');
    perform tests.ok(has_function_privilege(who,rpc,'execute')=(who='service_role'),who||' RPC grant');
    perform tests.ok(not has_function_privilege(who,'public.rehearsal_reading_readiness(uuid)','execute')
      and has_function_privilege(who,'public.rehearsal_reading_status(uuid)','execute')=(who='authenticated')
      and has_function_privilege(who,'public.rehearsal_reading_denial(uuid,uuid)','execute')=(who='service_role'),
      who||' has only the intended reading status access');
  end loop;
  perform tests.ok(not has_column_privilege('service_role','public.character_rule_versions','rules','select')
    and not has_column_privilege('service_role','public.character_rule_versions','knowledge','select')
    and not has_column_privilege('service_role','public.relationship_frame_versions','facts','select')
    and not has_table_privilege('service_role','public.approved_character_rules','select'),'no general access to private text');
end $$;

select tests.claims('dir');
set local role authenticated;
do $$
declare
  p uuid:=public.create_project('Local reading test');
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
  perform tests.put('rr-p',p);
  perform tests.put('rr-a',a);
  perform tests.put('rr-b',b);
  perform tests.put('rr-c',c);
  foreach person in array array[a,b,c] loop
    tone := case person when a then 'First' when b then 'Second' else 'Third' end;
    ruleset := jsonb_build_array(tone,'Inspect a promise','Check the calendar','Listen closely','Wait for a signal');
    notes := jsonb_build_object('knows',tone||' fact','suspects',tone||' suspicion',
      'unknown','Unknown note','conceals','Hidden note','misbeliefs','Correction');
    perform public.set_character_role(person,'supporting');
    perform public.character_profile_save(p,person,null,'{"backstory":"From the city"}');
    perform public.character_rules_save(p,person,0,1,1,ruleset,notes,false);
    perform public.character_rules_save(p,person,1,1,1,ruleset,notes,true);
    perform public.character_rules_save(p,person,2,1,1,ruleset,notes||'{"knows":"New draft"}',false);
  end loop;
  r:=public.concern_approve(p,b,1,'open','Test',50,p_kind=>'Aspiration',
    p_title=>'Check the map',p_settle_when=>'Agreement',p_fade=>0);
  perform tests.put('rr-root',r);
  perform public.relationship_frame_save(p,'research',0,a,b,2,2,r,facts,policy,false);
  perform public.relationship_frame_save(p,'research',1,a,b,2,2,r,facts,policy,true);
  perform public.relationship_frame_save(p,'research',2,a,b,2,2,r,facts,policy,false);
  r:=public.concern_approve(p,c,1,'open','Home',60,p_kind=>'Fear',
    p_title=>'Late again',p_settle_when=>'Arrive on time',p_fade=>0);
  policy:='{"hub":{"rule":2,"behavior":"defer","knowledge":"unknown","outlook":"strained"},
    "other":{"rule":4,"behavior":"pursue","knowledge":"knows","outlook":"open"}}';
  perform public.relationship_frame_save(p,'home',0,a,c,2,2,r,facts,policy,false);
  perform public.relationship_frame_save(p,'home',1,a,c,2,2,r,facts,policy,true);
  perform tests.ok(public.rehearsal_reading_status(p)='schedule_off','reading status does not create a schedule');
end $$;
reset role;
select tests.put('rr-run',gen_random_uuid()),tests.put('rr-lease',gen_random_uuid()),tests.put('rr-gen',gen_random_uuid());
insert into public.rehearsal_schedules(project_id,enabled,generation,version,enabled_by)
  values(tests.v('rr-p'),true,tests.v('rr-gen'),2,tests.v('dir'));
insert into public.rehearsal_runs(id,project_id,generation,run_date,day,opening,beat_version,status,started_at,lease)
  values(tests.v('rr-run'),tests.v('rr-p'),tests.v('rr-gen'),(clock_timestamp() at time zone 'UTC')::date,
    1,1,0,'running',clock_timestamp(),tests.v('rr-lease'));
insert into public.character_reasoning_limits(project_id,daily_limit_cents) values(tests.v('rr-p'),3);
create function tests.reserve_side(actor text default 'rr-a',partner text default 'rr-b',kind text default 'research',
  rev integer default 2, own_rev integer default 2, other_rev integer default 2)
returns jsonb language sql volatile as $$
  select public.reserve_rehearsal_reading(tests.v('rr-run'),tests.v('rr-lease'),kind,rev,
    tests.v(actor),tests.v(partner),own_rev,other_rev)
$$;
set local role authenticated;
select tests.ok(public.rehearsal_reading_status(tests.v('rr-p'))='permission_missing',
  'the director can distinguish desk funding from schedule permission');
select tests.claims('outsider');
select tests.ok(public.rehearsal_reading_status(tests.v('rr-p')) is null
  and public.rehearsal_reading_status(gen_random_uuid()) is null,'no status for unrelated or unknown projects');
reset role;
set local role service_role;
select set_config('request.jwt.claims','{}',true);
select tests.ok(public.rehearsal_reading_denial(tests.v('rr-run'),tests.v('rr-lease'))='permission_missing'
  and public.rehearsal_reading_denial(tests.v('rr-run'),gen_random_uuid()) is null
  and public.rehearsal_reading_denial(gen_random_uuid(),tests.v('rr-lease')) is null,
  'only the worker holding the current lease can diagnose this run');
select tests.ok(tests.reserve_side() is null,'manual funding does not allow scheduled readings');
reset role;
insert into public.rehearsal_reading_permissions(project_id,generation,schedule_version,director_id)
  values(tests.v('rr-p'),tests.v('rr-gen'),2,tests.v('dir'));
select tests.claims('dir');
-- Both scopes project the same denial. Neither should need an attempted reservation.
create function tests.reading_status_is(expected text) returns boolean language sql stable as $$
  select public.rehearsal_reading_status(tests.v('rr-p'))=expected
    and public.rehearsal_reading_denial(tests.v('rr-run'),tests.v('rr-lease'))=expected
$$;
do $$
declare
  p uuid:=tests.v('rr-p');
  rid uuid:=tests.v('rr-run');
begin
  perform tests.ok(tests.reading_status_is('ready'),'funded and current approval permits a future attempt');
  update public.projects set status='archived' where id=p;
  perform tests.ok(tests.reading_status_is('inactive'),'inactive film');
  update public.projects set status='active' where id=p;
  update public.rehearsal_reading_permissions set generation=gen_random_uuid() where project_id=p;
  perform tests.ok(tests.reading_status_is('schedule_changed'),'status reports changed generation');
  perform tests.ok(tests.reserve_side() is null,'different authorized generation denied');
  update public.rehearsal_reading_permissions set generation=tests.v('rr-gen'),schedule_version=1 where project_id=p;
  perform tests.ok(tests.reading_status_is('schedule_changed'),'status reports changed schedule version');
  perform tests.ok(tests.reserve_side() is null,'prior permission expires on schedule change');
  update public.rehearsal_reading_permissions set schedule_version=2,director_id=tests.v('committer') where project_id=p;
  perform tests.ok(tests.reading_status_is('schedule_changed'),'status reports changed authorizer');
  perform tests.ok(tests.reserve_side() is null,'different director denied');
  update public.rehearsal_reading_permissions set director_id=tests.v('dir') where project_id=p;
  update public.project_members set can_approve_creative=false where project_id=p and user_id=tests.v('dir');
  perform tests.ok(public.rehearsal_reading_status(p) is null and
    public.rehearsal_reading_denial(rid,tests.v('rr-lease'))='director_ineligible',
    'revoked director cannot read status, leased worker can diagnose revoked authorization');
  perform tests.ok(tests.reserve_side() is null,'revoked creative authority denied');
  update public.project_members set can_approve_creative=true,access_level='view' where project_id=p and user_id=tests.v('dir');
  perform tests.ok(tests.reserve_side() is null,'director with view-only access denied');
  update public.project_members set access_level='commit',accepted_at=null where project_id=p and user_id=tests.v('dir');
  perform tests.ok(tests.reserve_side() is null,'unaccepted membership denied');
  update public.project_members set accepted_at=now() where project_id=p and user_id=tests.v('dir');
  update public.rehearsal_schedules set enabled=false where project_id=p;
  perform tests.ok(tests.reading_status_is('schedule_off'),'disabled schedule is visible even with funding');
  perform tests.ok(tests.reserve_side() is null,'disabled schedule denied');
  update public.rehearsal_schedules set enabled=true where project_id=p;
  update public.rehearsal_runs set day=2 where id=rid;
  perform tests.ok(tests.reserve_side() is null,'unparented continuation denied');
  update public.rehearsal_runs set day=1,beat_version=1 where id=rid;
  perform tests.ok(tests.reserve_side() is null,'stale event revision denied');
  update public.rehearsal_runs set beat_version=0,started_at=statement_timestamp()-interval '10 minutes' where id=rid;
  perform tests.ok(public.rehearsal_reading_denial(rid,tests.v('rr-lease')) is null,'expired lease gets no reason');
  perform tests.ok(tests.reserve_side() is null,'expired lease denied');
  update public.rehearsal_runs set started_at=statement_timestamp(),run_date=run_date-1 where id=rid;
  perform tests.ok(public.rehearsal_reading_denial(rid,tests.v('rr-lease')) is null,'stale UTC slot gets no reason');
  perform tests.ok(tests.reserve_side() is null,'yesterday’s UTC slot denied');
  update public.rehearsal_runs set run_date=run_date+1 where id=rid;
  perform tests.ok(public.reserve_rehearsal_reading(rid,gen_random_uuid(),'research',2,tests.v('rr-a'),tests.v('rr-b'),2,2)
    is null,'incorrect lease denied');
  update public.sim_settings set paused=true where project_id=p;
  perform tests.ok(tests.reading_status_is('paused'),'paused schedule');
  perform tests.ok(tests.reserve_side() is null,'paused film denied');
  update public.sim_settings set paused=false,clock_day=1 where project_id=p;
  perform tests.ok(tests.reserve_side() is null,'changed opening denied');
  update public.sim_settings set clock_day=0 where project_id=p;
  update public.character_rule_versions set day=2 where character_id=tests.v('rr-b') and revision=2;
  perform tests.ok(tests.reserve_side() is null and tests.reserve_side('rr-b','rr-a') is null,
    'future approval excluded for both participants');
  update public.character_rule_versions set day=1 where character_id=tests.v('rr-b') and revision=2;
  update public.projects set settings=settings||'{"ai_monthly_budget_usd":0.24}' where id=p;
  perform tests.ok(tests.reading_status_is('monthly_limit'),'monthly minimum unavailable');
  perform tests.ok(tests.reserve_side() is null,'monthly budget unavailable');
  update public.projects set settings=settings||'{"ai_monthly_budget_usd":0.25}' where id=p;
  update public.character_reasoning_limits set daily_limit_cents=0 where project_id=p;
  perform tests.ok(tests.reading_status_is('daily_off'),'zero daily allowance');
  perform tests.ok(tests.reserve_side() is null,'zero allowance denied');
  update public.character_reasoning_limits set daily_limit_cents=3 where project_id=p;
end $$;

select set_config('request.jwt.claims','{}',true);
set local role service_role;
select tests.ok(tests.reserve_side('rr-a','rr-c') is null and tests.reserve_side('rr-c','rr-a') is null
  and tests.reserve_side('rr-b','rr-b') is null and tests.reserve_side('rr-a','rr-b','home') is null,
  'wrong cast, self and wrong frame denied');
select tests.ok(tests.reserve_side(rev=>3) is null and tests.reserve_side(own_rev=>3) is null
  and tests.reserve_side(other_rev=>3) is null and tests.reserve_side(rev=>null) is null,
  'draft or missing revisions rejected');
reset role;
select tests.ok(not exists(select from public.rehearsal_reading_attempts)
  and (select reserved_cents=0 from public.character_reasoning_limits where project_id=tests.v('rr-p')),
  'denials release no data or allowance');

select tests.claims('dir');
set local role authenticated;
select tests.ok(public.reserve_character_reasoning(tests.v('rr-p'),1),'manual attempt uses the shared allowance');
reset role;
select set_config('request.jwt.claims','{}',true);
set local role service_role;
select tests.ok(tests.reserve_side()=jsonb_build_object('uid',tests.v('dir'),
  'rules',jsonb_build_array('First','Inspect a promise','Check the calendar','Listen closely','Wait for a signal'),
  'knows','First fact','suspects','First suspicion'),'only approved speaker rules, facts and suspicions');
select tests.ok(tests.reserve_side() is null,'no duplicate speaker after a failed response');
reset role;
update public.rehearsal_runs set lease=tests.put('rr-lease',gen_random_uuid()) where id=tests.v('rr-run');
-- A new approval between attempts must not reopen either side on the old slot.
insert into public.relationship_frame_versions(project_id,kind,revision,status,hub_id,other_id,hub_revision,
  other_revision,concern_id,facts,policy,saved_by)
select project_id,kind,4,status,tests.v('rr-c'),other_id,hub_revision,other_revision,concern_id,facts,policy,saved_by
  from public.relationship_frame_versions where project_id=tests.v('rr-p') and kind='research' and revision=2;
select tests.ok(exists(select from public.approved_relationship_frames where project_id=tests.v('rr-p')
  and kind='research' and revision=4) and tests.reserve_side('rr-c','rr-b','research',4) is null
  and tests.reserve_side('rr-b','rr-c','research',4) is null,'actor substitutions cannot reopen a reserved encounter');
delete from public.relationship_frame_versions where project_id=tests.v('rr-p') and kind='research' and revision=4;
set local role service_role;
select tests.ok(tests.reserve_side() is null,'rotated lease cannot request the same speaker');
select tests.ok(tests.reserve_side('rr-b','rr-a')=jsonb_build_object('uid',tests.v('dir'),
  'rules',jsonb_build_array('Second','Inspect a promise','Check the calendar','Listen closely','Wait for a signal'),
  'knows','Second fact','suspects','Second suspicion'),'partner receives a separate projection');
select tests.ok(tests.reserve_side('rr-a','rr-c','home') is null,'shared allowance exhausted');
reset role;
select tests.claims('dir');
set local role authenticated;
select tests.ok(not public.reserve_character_reasoning(tests.v('rr-p'),1),'manual allowance is exhausted too');
reset role;
select tests.ok(tests.reading_status_is('daily_exhausted'),'shared daily allowance exhausted');
select tests.ok((select reserved_cents=3 from public.character_reasoning_limits where project_id=tests.v('rr-p'))
  and (select count(*)=2 from public.rehearsal_reading_attempts),'three reservations, two unique encounter sides');

-- Simulate a new calendar day with the slot unchanged. Renewing the
-- allowance cannot authorize a repeat of yesterday's failed attempt.
update public.character_reasoning_limits set reserved_on=reserved_on-1 where project_id=tests.v('rr-p');
select tests.ok(tests.reading_status_is('ready'),'yesterday’s reservations do not block today');
set local role service_role;
select tests.ok(tests.reserve_side() is null and tests.reserve_side('rr-a','rr-c','home') is not null,
  'rollover allows a second encounter and keeps the original receipts');
reset role;
select tests.ok((select reserved_cents=1 and reserved_on=(clock_timestamp() at time zone 'America/New_York')::date
  from public.character_reasoning_limits where project_id=tests.v('rr-p')),'the counter rolls on New York time');

-- Build a second inert daily slot and vary the saved parent, never a live rehearsal.
select tests.put('rr-old',tests.v('rr-run'));
update public.rehearsal_runs set run_date=run_date-1,status='complete',lease=null,
  finished_at=clock_timestamp(),result=jsonb_build_object('v',1,'id',id,'project',project_id,
    'generation',generation,'day',day,'runDate',(run_date-1)::text,'seed','{}'::jsonb)
  where id=tests.v('rr-old');
select tests.ok(tests.reserve_side('rr-c','rr-a','home') is null,'a completed slot cannot receive another reservation');
select tests.ok(public.rehearsal_reading_denial(tests.v('rr-run'),tests.v('rr-lease')) is null,
  'worker cannot probe a saved run');
insert into public.rehearsal_runs(id,project_id,generation,run_date,day,opening,beat_version,status,started_at,lease,parent_id)
  values(tests.put('rr-run',gen_random_uuid()),tests.v('rr-p'),tests.v('rr-gen'),(clock_timestamp() at time zone 'UTC')::date,
    2,1,0,'running',clock_timestamp(),tests.v('rr-lease'),tests.v('rr-old'));
select tests.ok(tests.reserve_side() is null,'unframed parent cannot acquire new policy');
select tests.ok(tests.reading_status_is('unframed'),'even fully funded, the existing baseline stays unframed');
update public.rehearsal_runs set result=jsonb_set(result,'{seed,relationships}',jsonb_build_object('version',1,'frames',
  (select jsonb_agg(jsonb_build_object('kind',kind,'revision',revision,'hub',hub_id,'other',other_id,'concern',concern_id,
    'hubRevision',hub_revision,'otherRevision',other_revision,'policy',policy))
    from public.approved_relationship_frames where project_id=tests.v('rr-p') and kind='research')))
  where id=tests.v('rr-old');
select tests.ok(tests.reserve_side('rr-a','rr-c','home') is null,'a new pair cannot join an existing private history');
select tests.ok(tests.reading_status_is('ready'),'one matching pair suffices');
update public.rehearsal_runs set result=jsonb_set(result,'{seed,relationships,frames,0,hubRevision}','3')
  where id=tests.v('rr-old');
select tests.ok(tests.reserve_side() is null,'parent with a different rule revision denied');
select tests.ok(tests.reading_status_is('no_frames'),'neither approved pair matches the parent');
update public.rehearsal_runs set result=jsonb_set(result,'{seed,relationships,frames,0,hubRevision}','2')
  where id=tests.v('rr-old');
update public.character_concerns set intensity=5,fade=10 where id=tests.v('rr-root');
select tests.ok(tests.reserve_side() is null,'a faded opening concern no longer supports an encounter');
update public.character_concerns set intensity=50,fade=0 where id=tests.v('rr-root');
set local role service_role;
select tests.ok(tests.reserve_side() is not null,'matching framed continuation authorized');
reset role;
set local role authenticated;
select public.character_profile_save(tests.v('rr-p'),tests.v('rr-a'),1,'{"backstory":"Moved by the sea"}');
reset role;
set local role service_role;
select tests.ok(tests.reserve_side('rr-b','rr-a') is null,'changed partner profile blocks its earlier approval');
reset role;
select tests.ok(tests.reading_status_is('no_frames'),'a changed profile invalidates old approvals');
select tests.ok((select reserved_cents=2 from public.character_reasoning_limits where project_id=tests.v('rr-p'))
  and not exists(select from public.agent_runs where project_id=tests.v('rr-p'))
  and not exists(select from public.resource_transactions where project_id=tests.v('rr-p')),
  'scope checks and counters never create provider receipts');

select n,passed,label,detail from tests.results order by n;
do $$ begin
  if exists(select from tests.results where not passed) then raise exception 'Rehearsal reading tests failed'; end if;
end $$;
rollback;
