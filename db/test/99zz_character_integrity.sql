-- Character integrity and private, versioned director decisions.
\set ON_ERROR_STOP 1
reset role;
begin;
delete from tests.results;
select tests.ok(not has_table_privilege('anon','public.character_rule_versions','select')
  and not has_table_privilege('anon','public.approved_character_moves','select')
  and not has_function_privilege('anon','public.character_rules_save(uuid,uuid,int,int,int,jsonb,jsonb,boolean,jsonb)','execute'),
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
    null::jsonb, 'null', '[]', facts-'misbeliefs', facts||'{"extra":""}', facts-'knows', facts-'unknown', facts||'{"suspects":null}', facts||'{"conceals":true}',
    facts||jsonb_build_object('misbeliefs',repeat('a',1001))
  ] loop
    perform tests.throws(format(cmd,film,person,0,3,1,choices,bad,false),'22023',
      'malformed knowledge rejected: '||coalesce(left(bad::text,120),'SQL null'));
  end loop;
  perform tests.ok(not exists(select from public.character_rule_versions where project_id=film),
    'rejections create no drafts or approvals');
  perform tests.ok(public.character_rules_save(film,person,0,3,1,choices,facts,false)=1,'first draft saved');
  perform tests.ok((select moves='{}'::jsonb from public.current_character_rules where character_id=person),
    'implicit empty moves persist');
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
-- Day two. No prose should be required to invent a hidden fact.
do $$
declare
  film uuid := tests.v('ci-film');
  person uuid := tests.v('ci-person');
  mate uuid := public.create_entity(film,'character','Scout','{"summary":"A scout"}');
  choices jsonb := '["Checks the log.","Watches the tide.","Requests a second reading.","Consults the crew.","Keeps a written record."]';
  blank jsonb := '{"knows":"","suspects":"","misbeliefs":"","conceals":"","unknown":""}';
  bad jsonb;
  root uuid; other_root uuid; foreign_root uuid; removed uuid; resolved uuid; reopened uuid; fading uuid;
  cmd text := 'select public.character_rules_save(%L,%L,%L,4,%L,%L,%L,%L,%L)';
  selected jsonb;
begin
  perform public.set_character_role(mate,'supporting');
  root := public.concern_approve(film,person,2,'open','Watch',60,p_kind=>'Fear',
    p_title=>'Missing the ship',p_settle_when=>'Check the log',p_fade=>0);
  perform tests.put('ci-root',root);
  other_root := public.concern_approve(film,mate,2,'open','Fog',60,p_kind=>'Fear',
    p_title=>'Fog',p_settle_when=>'See clearly',p_fade=>0);
  foreign_root := public.concern_approve(tests.v('ci-other'),tests.v('ci-away'),1,'open','Weather',60,p_kind=>'Fear',
    p_title=>'Storm',p_settle_when=>'See clear sky',p_fade=>0);
  fading := public.concern_approve(film,person,2,'open','Lamp',5,p_kind=>'Fear',
    p_title=>'No light',p_settle_when=>'Lamp lit',p_fade=>5);
  removed := public.concern_approve(film,person,2,'open','Crew',30,p_kind=>'Fear',
    p_title=>'No crew',p_settle_when=>'Crew arrives',p_fade=>0);
  perform public.concern_approve(film,person,2,'withdraw','Updated',0,removed,removed);

  foreach bad in array array[
    null::jsonb, 'null','[]','{"invalid-key":"plan"}',jsonb_build_object(root,'other'),
    jsonb_build_object(root,1),jsonb_build_object(root,null),jsonb_build_object(root,'["plan"]'::jsonb),
    (select jsonb_object_agg(gen_random_uuid(),'plan') from generate_series(1,51))
  ] loop
    perform tests.throws(format(cmd,film,person,4,2,choices,blank,false,bad),'22023','invalid opening moves');
  end loop;
  foreach bad in array array[jsonb_build_object(other_root,'plan'),jsonb_build_object(foreign_root,'plan'),
    jsonb_build_object(removed,'press'),jsonb_build_object(root,'verify',removed,'pause')] loop
    perform tests.throws(format(cmd,film,person,4,2,choices,blank,false,bad),'PT409',
      'all selected roots must be active and belong to this character and film');
  end loop;

  selected := jsonb_build_object(root,'probe',fading,'plan');
  perform tests.ok(public.character_rules_save(film,person,4,4,2,choices,blank,false,selected)=5,
    'blank knowledge fields and multiple active concerns are valid');
  perform tests.ok((select moves=selected and knowledge=blank from public.current_character_rules where character_id=person)
    and not exists(select from public.approved_character_moves where character_id=person),
    'draft visible only in director review, previous profile approval excluded');
  resolved := public.concern_approve(film,person,2,'resolve','Ship arrives',0,root,root);
  perform tests.throws(format(cmd,film,person,5,2,choices,blank,true,selected),'PT409',
    'resolution between draft and approval blocks the stale move');
  reopened := public.concern_approve(film,person,2,'reopen','Ship gone again',35,root,resolved);
  perform tests.throws(format(cmd,film,person,5,2,choices,blank,true,jsonb_build_object(reopened,'pause')),'PT409',
    'a later ledger entry is not the opening root');
  perform tests.ok(public.character_rules_save(film,person,5,4,2,choices,blank,true,selected)=6,
    'reopening restores eligibility of the root');
  perform tests.ok((select moves=selected and day=2 from public.approved_character_moves where character_id=person),
    'approval projects the correct moves and day');
  perform tests.ok(public.character_rules_save(film,person,6,4,2,choices,blank,false,jsonb_build_object(root,'verify'))=7
    ,'a newer draft uses a different opening');
  perform tests.ok((select moves=selected from public.approved_character_moves where character_id=person),
    'a newer draft leaves approved choices intact');
  perform tests.claims('committer');
  perform tests.ok(not exists(select from public.approved_character_moves where project_id=film),
    'a non-director cannot read approved moves');
  perform tests.claims('dir');
  perform public.sim_day_close(film,2);
  perform tests.throws(format(cmd,film,person,7,3,choices,blank,false,selected),'PT409',
    'faded to exactly zero on day three');
  perform tests.ok(public.character_rules_save(film,person,7,4,3,choices,blank,false,jsonb_build_object(root,'consult'))=8,
    'can remove faded root from draft');
  perform tests.ok(public.character_rules_save(film,person,8,4,3,choices,blank,true,jsonb_build_object(root,'pause'))=9,
    'approve a different move on a new day');
end $$;
reset role;
set local role service_role;
select tests.ok((select count(*)=1 and bool_and(day=3 and moves=jsonb_build_object(tests.v('ci-root'),'pause')
    and to_jsonb(a)-array['project_id','character_id','day','moves']='{}'::jsonb)
    from public.approved_character_moves a where character_id=tests.v('ci-person')),
  'scheduled reads get the latest approved moves without private rule or knowledge prose');
select tests.throws('select knowledge from public.character_rule_versions','42501','scheduled reads cannot fetch private knowledge');
reset role;
select n, passed, label, detail from tests.results order by n;
do $$ begin
  if exists(select from tests.results where not passed) then raise exception 'Character integrity tests failed'; end if;
end $$;
rollback;
