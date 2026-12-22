-- Character integrity and private, versioned director decisions.
\set ON_ERROR_STOP 1
reset role;
begin;
delete from tests.results;
select tests.ok(not has_table_privilege('anon','public.character_rule_versions','select')
  and not has_function_privilege('anon','public.character_rules_save(uuid,uuid,int,int,int,jsonb,jsonb,boolean)','execute'),
  'no anonymous access to rules or private knowledge');
select tests.ok(not has_table_privilege('authenticated','public.character_rule_versions','insert,update,delete,truncate'),
  'even a director cannot write history directly');

select tests.claims('dir');
set local role authenticated;
select tests.put('ci-film',public.create_project('Harbor'));
select tests.put('ci-other',public.create_project('Other harbor'));
select tests.put('ci-person',public.create_entity(tests.v('ci-film'),'character','Keeper','{"summary":"A keeper"}'));
select tests.put('ci-away',public.create_entity(tests.v('ci-other'),'character','Keeper','{"summary":"Another keeper"}'));
select public.set_character_role(tests.v('ci-person'),'supporting');
select public.set_character_role(tests.v('ci-away'),'supporting');

-- A field shift cannot enter confirmed facts through the editor or a suggestion.
do $$
declare
  film uuid := tests.v('ci-film');
  person uuid := tests.v('ci-person');
  shifted jsonb := '{"writing":"As stress rises, she pauses.","samples":"If writing to the crew, be brief.","pressure":"“Who is on watch?”"}';
begin
  perform tests.throws(format('select public.character_profile_save(%L,%L,null,%L)',film,person,shifted),
    '22023','shift rejected at first save');
  perform tests.ok(not exists(select from public.character_profiles where entity_id=person)
    and not exists(select from public.character_profile_versions where entity_id=person),'no partial first save');
  perform tests.ok(public.character_profile_save(film,person,null,shifted-'pressure')=1,
    'two signals alone do not block a profile');
  perform tests.throws(format('select public.character_profile_save(%L,%L,1,%L)',film,person,shifted),
    '22023','shift rejected when editing');
end $$;
reset role;
insert into public.project_members(project_id,user_id,project_role,access_level,accepted_at)
values(tests.v('ci-film'),tests.v('committer'),'collaborator','commit',now());
update public.character_profiles set proposed='[{"id":"quote","field":"pressure","text":"“Who is on watch?”"}]'
  where entity_id=tests.v('ci-person');
set local role authenticated;

do $$
declare
  film uuid := tests.v('ci-film');
  person uuid := tests.v('ci-person');
  choices jsonb := '["Checks the log.","Watches the tide.","Requests a second reading.","Consults the crew.","Keeps a written record."]';
  facts jsonb := '{"knows":"The ship left.","suspects":"Fog delayed it.","misbeliefs":"","conceals":"","unknown":"Where it docked."}';
  bad jsonb;
  cmd text := 'select public.character_rules_save(%L,%L,%L,%L,%L,%L,%L,%L)';
begin
  perform tests.throws(format('select public.character_proposal_decide(%L,%L,''quote'',true,null)',film,person),
    '22023','accepting a suggestion cannot complete a field shift');
  perform tests.ok((select version=1 and not (confirmed ? 'pressure') and proposed->0->>'id'='quote'
      from public.character_profiles where entity_id=person)
    and (select count(*)=1 from public.character_profile_versions where entity_id=person),
    'failed save and failed acceptance preserve the proposal, profile and version history');
  perform tests.ok(public.character_proposal_decide(film,person,'quote',true,'Checks her log twice.')=2,
    'a corrected proposal can still be accepted');
  perform tests.ok(public.character_profile_save(film,person,2,'{"backstory":"Grew up near the harbor."}')=3,
    'correcting a profile preserves its history');

  perform tests.throws(format(cmd,film,tests.v('ci-away'),0,3,1,choices,facts,false),'PT404','no cross-film rules');
  perform tests.throws(format(cmd,film,person,0,3,1,choices,facts,true),'PT409','approval needs a draft');
  foreach bad in array array[
    null::jsonb, 'null', '{}', choices-0, choices||'["six","seven","eight"]', choices||'[null]',
    choices||'[false]', choices||'["  "]', choices||'["two\nlines"]', choices||jsonb_build_array(repeat('a',321))
  ] loop
    perform tests.throws(format(cmd,film,person,0,3,1,bad,facts,false),'22023',
      'malformed rules rejected: '||coalesce(left(bad::text,120),'SQL null'));
  end loop;
  foreach bad in array array[
    null::jsonb, 'null', '[]', facts-'misbeliefs', facts||'{"extra":""}', facts||'{"knows":" "}',
    facts||'{"unknown":""}', facts||'{"suspects":null}', facts||'{"conceals":true}',
    facts||jsonb_build_object('misbeliefs',repeat('a',1001))
  ] loop
    perform tests.throws(format(cmd,film,person,0,3,1,choices,bad,false),'22023',
      'malformed knowledge rejected: '||coalesce(left(bad::text,120),'SQL null'));
  end loop;
  perform tests.ok(not exists(select from public.character_rule_versions where project_id=film),
    'rejections create no drafts or approvals');
  perform tests.ok(public.character_rules_save(film,person,0,3,1,choices,facts,false)=1,'first draft saved');
  perform tests.ok((select status='draft' and profile_version=3 and day=1 and saved_by=tests.v('dir')
      and rules=choices and knowledge=facts from public.character_rule_versions
      where project_id=film and character_id=person and revision=1),'director can reload the complete draft');

  perform tests.claims('committer');
  perform tests.ok(not exists(select from public.character_rule_versions where project_id=film),'committer cannot see private drafts');
  perform tests.throws(format(cmd,film,person,1,3,1,choices,facts,false),'42501','committer cannot save drafts');
  perform tests.throws(format(cmd,film,person,1,3,1,choices,facts,true),'42501','committer cannot approve');
  perform tests.ok(not exists(select from public.current_character_rules where project_id=film),
    'the current view also enforces director access');
  perform tests.claims('outsider');
  perform tests.ok(not exists(select from public.character_rule_versions where project_id=film),'outsider cannot read');
  perform tests.claims('dir');
  perform tests.throws(format(cmd,film,person,0,3,1,choices,facts,false),'PT409','stale draft revision');
  perform tests.throws(format(cmd,film,person,1,2,1,choices,facts,true),'PT409','stale profile');
  perform tests.throws(format(cmd,film,person,1,3,2,choices,facts,true),'PT409','wrong story day');

  perform tests.ok(public.character_rules_save(film,person,1,3,1,choices||'["Signals by lantern."]',facts,true)=2,
    'director edits and approves in a single pass');
  perform tests.throws(format(cmd,film,person,1,3,1,choices,facts,true),'PT409','same approval cannot be replayed');
  perform tests.ok((select count(*)=2 and bool_or(revision=1 and status='draft')
      and bool_or(revision=2 and status='approved' and saved_by=tests.v('dir') and knowledge=facts and rules=choices||'["Signals by lantern."]')
      from public.character_rule_versions where project_id=film and character_id=person),
    'approval appends a decision and keeps the draft');
  perform tests.ok((select version=3 and confirmed='{"backstory":"Grew up near the harbor."}'::jsonb
      from public.character_profiles where entity_id=person)
    and not exists(select from public.rehearsal_runs where project_id=film)
    and not exists(select from public.sim_state_changes where project_id=film),
    'private decisions leave shared profiles, rehearsal history and scores alone');
  perform tests.claims('committer');
  perform tests.ok(not exists(select from public.character_rule_versions where project_id=film),
    'approval does not disclose private knowledge to the crew');

  perform tests.claims('dir');
  perform tests.throws(format(cmd,film,person,2,3,1,choices,facts,true),'PT409','approved history cannot serve as a new draft');
  perform tests.ok(public.character_rules_save(film,person,2,3,1,choices,facts,false)=3,
    'a revision can follow an approval');
  perform public.character_profile_save(film,person,3,'{"backstory":"Moved inland."}');
  perform tests.throws(format(cmd,film,person,3,4,1,choices,facts,true),'PT409',
    'submitting the latest profile number alone cannot revive a stale draft');
  perform tests.ok(public.character_rules_save(film,person,3,4,1,choices,facts,false)=4,
    'the director may save a fresh draft against the new profile');
  perform tests.ok((select count(*)=1 and max(revision)=4 from public.current_character_rules where project_id=film),
    'the current view shows the latest revision once');
  perform public.sim_day_close(film,1);
  perform tests.throws(format(cmd,film,person,4,4,1,choices,facts,true),'PT409','cannot approve yesterday’s draft');
  perform tests.throws(format(cmd,film,person,4,4,2,choices,facts,true),'PT409','cannot silently redate yesterday’s draft');
  perform tests.ok((select count(*)=4 and count(*) filter(where status='approved')=1
      from public.character_rule_versions where character_id=person),
    'later drafts preserve the approved revision');
end $$;
reset role;
select n, passed, label, detail from tests.results order by n;
do $$ begin
  if exists(select from tests.results where not passed) then raise exception 'Character integrity tests failed'; end if;
end $$;
rollback;
