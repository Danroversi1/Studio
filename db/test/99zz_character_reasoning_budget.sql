-- Local-only fixtures. The migration itself creates no settings or reservations.
\set ON_ERROR_STOP 1
reset role;
begin;
delete from tests.results;
select tests.ok(not exists(select from public.character_reasoning_limits),'no provisioned films by default');
do $$
declare
  who text;
begin
  foreach who in array array['anon','authenticated','service_role'] loop
    perform tests.ok(not has_table_privilege(who,'public.character_reasoning_limits',
      'select,insert,update,delete,truncate,references,trigger'),who||' has no direct limit or counter access');
    perform tests.ok(not has_function_privilege(who,'public.character_reasoning_eligible(uuid,int,date)','execute'),
      who||' cannot choose a reservation date');
    if who<>'authenticated' then
      perform tests.ok(not has_function_privilege(who,'public.reserve_character_reasoning(uuid,int)','execute')
        and not has_function_privilege(who,'public.character_reasoning_available(uuid,int)','execute'),
        who||' cannot check or consume an allowance');
    end if;
  end loop;
end $$;

select tests.claims('dir');
set local role authenticated;
select tests.put('cr-film',public.create_project('Test allowance'));
select tests.put('cr-second',public.create_project('Other test allowance'));
select tests.ok(not public.character_reasoning_available(tests.v('cr-film'),1)
  and not public.reserve_character_reasoning(tests.v('cr-film'),1),'missing setting is off');
select tests.throws($q$insert into public.character_reasoning_limits(project_id,daily_limit_cents)
  values(tests.v('cr-film'),1)$q$,'42501','director cannot create a spending allowance');
reset role;
select tests.ok(not exists(select from public.character_reasoning_limits),'checking does not create a row');
insert into public.character_reasoning_limits(project_id) values(tests.v('cr-film')),(tests.v('cr-second'));
insert into public.project_members(project_id,user_id,project_role,access_level,can_authorize_spend,accepted_at)
values(tests.v('cr-film'),tests.v('committer'),'collaborator','commit',false,now()),
      (tests.v('cr-film'),tests.v('ep'),'executive_producer','commit',true,now());
select tests.throws($q$update public.character_reasoning_limits set daily_limit_cents=-1$q$,'23514','no negative caps');
set local role authenticated;
select tests.ok(not public.character_reasoning_available(tests.v('cr-film'),1)
  and not public.reserve_character_reasoning(tests.v('cr-film'),1),'explicit default is zero');
select tests.throws($q$update public.character_reasoning_limits set daily_limit_cents=500$q$,
  '42501','director cannot raise a cap');
reset role;
update public.character_reasoning_limits set daily_limit_cents=2 where project_id=tests.v('cr-film');
update public.character_reasoning_limits set daily_limit_cents=1 where project_id=tests.v('cr-second');
set local role authenticated;
do $$
declare
  p uuid:=tests.v('cr-film');
  who text;
begin
  foreach who in array array['committer','ep','outsider'] loop
    perform tests.claims(who);
    perform tests.ok(not public.character_reasoning_available(p,1)
      and not public.reserve_character_reasoning(p,1),who||' cannot check or spend');
  end loop;
  perform tests.claims('dir');
  perform tests.ok(not public.character_reasoning_available(p,2)
    and not public.reserve_character_reasoning(p,2) and not public.reserve_character_reasoning(p,null),
    'invalid or stale story day denied');
  perform tests.ok(public.character_reasoning_available(p,1) and public.character_reasoning_available(p,1),
    'a director can check a funded project repeatedly');
end $$;
reset role;
select tests.ok((select reserved_cents=0 and reserved_on is null from public.character_reasoning_limits
  where project_id=tests.v('cr-film')),'read-only checks and denied requests consume nothing');
select tests.ok(not exists(select from public.sim_settings where project_id=tests.v('cr-film')),
  'no implicit world clock initialization');

-- Force a session date different from New York even on a machine running on ET.
select set_config('TimeZone',case when extract(hour from clock_timestamp() at time zone 'America/New_York')<7
  then 'Etc/GMT+12' else 'Pacific/Kiritimati' end,true);
set local role authenticated;
select tests.ok(public.reserve_character_reasoning(tests.v('cr-film'),1),'first single request admitted');
select tests.ok(public.character_reasoning_available(tests.v('cr-film'),1),'one more cent fits');
select tests.ok((select count(*) filter (where public.reserve_character_reasoning(tests.v('cr-film'),1))=1
  from generate_series(1,8)),'one of eight attempts takes the last slot');
select tests.ok(not public.character_reasoning_available(tests.v('cr-film'),1)
  and not public.reserve_character_reasoning(tests.v('cr-film'),1),'no overrun after exact cap');
select tests.ok(public.reserve_character_reasoning(tests.v('cr-second'),1),'other film has its own cap');
select public.sim_day_close(tests.v('cr-film'),1);
select tests.ok(not public.reserve_character_reasoning(tests.v('cr-film'),2),
  'advancing the story clock does not reset a calendar limit');
reset role;
select tests.ok((select reserved_cents=2 and reserved_on=(clock_timestamp() at time zone 'America/New_York')::date
  and reserved_on<>current_date from public.character_reasoning_limits where project_id=tests.v('cr-film')),
  'cap is measured in whole cents on the New York date');
select tests.ok(not exists(select from public.resource_transactions where project_id=tests.v('cr-film'))
  and not exists(select from public.agent_runs where project_id=tests.v('cr-film')),
  'no automatic billing or agent work');

-- The owner simulates yesterday's consumed allowance, never a caller-supplied date.
update public.character_reasoning_limits set reserved_on=reserved_on-1 where project_id=tests.v('cr-film');
set local role authenticated;
select tests.ok(not public.reserve_character_reasoning(tests.v('cr-film'),1)
  and public.character_reasoning_available(tests.v('cr-film'),2),'calendar rollover still requires the current story day');
reset role;
select tests.ok((select reserved_cents=2 and reserved_on=(clock_timestamp() at time zone 'America/New_York')::date-1
  from public.character_reasoning_limits where project_id=tests.v('cr-film')),
  'read-only availability does not reset the counter');
set local role authenticated;
select tests.ok(public.reserve_character_reasoning(tests.v('cr-film'),2),'first request after rollover');
reset role;
select tests.ok((select reserved_cents=1 and reserved_on=(clock_timestamp() at time zone 'America/New_York')::date
  from public.character_reasoning_limits where project_id=tests.v('cr-film')),
  'rollover resets and reserves in the same write');

-- Ordinary film budget remains a prerequisite even with one cent left today.
set local role authenticated;
select tests.claims('ep');
select public.set_ai_budget(tests.v('cr-film'),0);
select tests.claims('dir');
select tests.ok(not public.character_reasoning_available(tests.v('cr-film'),2)
  and not public.reserve_character_reasoning(tests.v('cr-film'),2),'unavailable monthly budget blocks both paths');
select tests.claims('ep');
select public.set_ai_budget(tests.v('cr-film'),0.25);
select tests.claims('dir');
select tests.ok(public.reserve_character_reasoning(tests.v('cr-film'),2),'restored film budget leaves the final slot intact');
select tests.ok(not public.reserve_character_reasoning(tests.v('cr-film'),2),'no refund or additional slot');
reset role;
select tests.ok((select reserved_cents=2 and daily_limit_cents=2 from public.character_reasoning_limits
  where project_id=tests.v('cr-film')) and public.studio_ai_budget_usd(tests.v('cr-film'))=0.25,
  'reservations never change either spending limit');

select n,passed,label,detail from tests.results order by n;
do $$ begin
  if exists(select from tests.results where not passed) then raise exception 'Reasoning allowance tests failed'; end if;
end $$;
rollback;
