-- Local fixtures only. No live projects, models, scheduled jobs or story approvals.
\set ON_ERROR_STOP 1
reset role;
begin;
delete from tests.results;
select tests.ok(not has_function_privilege('anon',
  'public.relationship_frame_save(uuid,text,int,uuid,uuid,int,int,uuid,jsonb,jsonb,boolean)','execute')
  and not has_table_privilege('anon','public.approved_relationship_frames','select')
  and not has_table_privilege('anon','public.current_relationship_frames','select')
  and not has_table_privilege('anon','public.approved_character_rules','select'),'no anonymous frame access');
select tests.ok(not has_table_privilege('authenticated','public.relationship_frame_versions','insert,update,delete,truncate')
  and not has_table_privilege('service_role','public.relationship_frame_versions','insert,update,delete,truncate'),
  'no direct changes to frame history');

select tests.claims('dir');
set local role authenticated;
select tests.put('rp-film',public.create_project('Island'));
select tests.put('rp-away',public.create_project('Inland'));
reset role;
insert into public.project_members(project_id,user_id,project_role,access_level,accepted_at)
values(tests.v('rp-film'),tests.v('committer'),'collaborator','commit',now());
set local role authenticated;

do $$
declare
  p uuid:=tests.v('rp-film'); q uuid:=tests.v('rp-away');
  a uuid:=public.create_entity(p,'character','Keeper','{"summary":"Keeper"}');
  b uuid:=public.create_entity(p,'character','Sailor','{"summary":"Sailor"}');
  c uuid:=public.create_entity(p,'character','Miner','{"summary":"Miner"}');
  d uuid:=public.create_entity(p,'character','Clerk','{"summary":"Clerk"}');
  away uuid:=public.create_entity(q,'character','Clerk','{"summary":"Clerk"}');
  person uuid;
  r uuid; h uuid; fading uuid; withdrawn uuid; gone uuid; closed uuid; reopened uuid; backup uuid;
  ruleset jsonb:='["Read the log.","Check tides.","Ask the crew.","Signal the bridge.","Stay ashore."]';
  notes jsonb:='{"knows":"The dock is open.","suspects":"","conceals":"","misbeliefs":"  ","unknown":""}';
  facts jsonb:='{"hubWork":"Navigation","otherWork":"Piloting","standing":"No command",
    "exchange":"Observations","hubReading":"Private first reading","otherReading":"Private second reading"}';
  research jsonb:='{"hub":{"rule":1,"behavior":"recheck","knowledge":"knows","outlook":"open"},
    "other":{"rule":5,"behavior":"share","knowledge":"unknown","outlook":"guarded"}}';
  home jsonb:='{"hub":{"rule":2,"behavior":"defer","knowledge":"unknown","outlook":"strained"},
    "other":{"rule":4,"behavior":"pursue","knowledge":"knows","outlook":"open"}}';
  cmd text:='select public.relationship_frame_save(%L,%L,%L,%L,%L,%L,%L,%L,%L,%L,%L)';
  bad jsonb;
begin
  perform tests.put('rp-a',a);
  perform tests.put('rp-b',b);
  perform tests.put('rp-c',c);
  foreach person in array array[a,b,c,d] loop
    perform public.set_character_role(person,'supporting');
    perform public.character_profile_save(p,person,null,'{"backstory":"Born on an island."}');
    perform public.character_rules_save(p,person,0,1,1,ruleset,notes,false);
    if person<>d then perform public.character_rules_save(p,person,1,1,1,ruleset,notes,true); end if;
  end loop;
  r:=public.concern_approve(p,b,1,'open','Benchmark',50,p_kind=>'Aspiration',
    p_title=>'Check a forecast',p_settle_when=>'Consensus',p_fade=>0);
  h:=public.concern_approve(p,c,1,'open','Task',45,p_kind=>'Fear',
    p_title=>'No plan',p_settle_when=>'Set a date',p_fade=>0);
  fading:=public.concern_approve(p,c,1,'open','Fading',5,p_kind=>'Fear',
    p_title=>'No blanket',p_settle_when=>'Stay warm',p_fade=>5);
  withdrawn:=public.concern_approve(p,b,1,'open','Withdraw',30,p_kind=>'Fear',
    p_title=>'Heavy fog',p_settle_when=>'Clear weather',p_fade=>0);
  perform public.concern_approve(p,b,1,'withdraw','Mistake',0,withdrawn,withdrawn);
  gone:=public.concern_approve(q,away,1,'open','Weather',50,p_kind=>'Fear',
    p_title=>'Lightning',p_settle_when=>'Storm ends',p_fade=>0);
  backup:=public.concern_approve(p,b,1,'open','Backup',30,p_kind=>'Fear',
    p_title=>'No map',p_settle_when=>'Find map',p_fade=>0);
  perform tests.put('rp-r',r);
  perform tests.put('rp-h',h);

  perform tests.throws(format(cmd,p,'other',0,a,b,2,2,r,facts,research,false),'22023','closed kind list');
  perform tests.throws(format(cmd,p,'research',0,a,a,2,2,r,facts,research,false),'22023','no self-pair');
  perform tests.throws(format(cmd,p,'research',0,a,away,2,2,r,facts,research,false),'PT404','actor in another film');
  perform tests.throws(format(cmd,p,'research',0,d,b,1,2,r,facts,research,false),'PT409','draft rules unavailable');
  perform tests.throws(format(cmd,p,'research',0,a,b,2,1,r,facts,research,false),'PT409','wrong partner revision');
  perform tests.throws(format(cmd,p,'research',0,a,b,2,2,withdrawn,facts,research,false),'PT409','withdrawn root');
  perform tests.throws(format(cmd,p,'research',0,a,b,2,2,h,facts,research,false),'PT409','another person’s root');
  perform tests.throws(format(cmd,p,'research',0,a,b,2,2,gone,facts,research,false),'PT409','another film’s root');
  foreach bad in array array[null::jsonb,'[]','null',facts-'hubWork',facts||'{"extra":1}',facts||'{"standing":null}',
    facts||'{"exchange":"   "}',facts||jsonb_build_object('otherReading',repeat('x',501))] loop
    perform tests.throws(format(cmd,p,'research',0,a,b,2,2,r,bad,research,false),'22023','invalid private facts rejected');
  end loop;
  foreach bad in array array[null::jsonb,'null','[]',research-'hub',research||'{"extra":"leak"}',
    research||'{"other":1}',research#-'{hub,knowledge}',jsonb_set(research,'{other,text}','"leak"'),
    jsonb_set(research,'{hub,rule}','0'),jsonb_set(research,'{hub,rule}','"1"'),
    jsonb_set(research,'{hub,rule}','2.4'),jsonb_set(research,'{hub,rule}','6'),
    jsonb_set(research,'{other,rule}','7'),jsonb_set(research,'{other,outlook}','null'),
    jsonb_set(research,'{hub,outlook}','"very open"'),jsonb_set(research,'{other,knowledge}','"misbeliefs"'),
    jsonb_set(research,'{hub,knowledge}','"suspects"'),jsonb_set(research,'{hub,knowledge}','"guesses"'),
    jsonb_set(research,'{hub,behavior}','"share"'),jsonb_set(research,'{other,behavior}','"ask"'),home] loop
    perform tests.throws(format(cmd,p,'research',0,a,b,2,2,r,facts,bad,false),'22023','invalid or unsupported policy');
  end loop;
  perform tests.throws(format(cmd,p,'research',0,a,b,2,2,r,facts,research,true),'PT409','cannot skip a first draft');
  perform tests.ok(public.relationship_frame_save(p,'research',0,a,b,2,2,r,facts,research,false)=1,'first draft');
  perform tests.ok((select f.facts->>'hubWork'='Navigation' and revision=1 from public.current_relationship_frames f
    where project_id=p) and not exists(select from public.approved_relationship_frames where project_id=p),
    'director sees a draft and no rehearsal choices');
  perform tests.throws(format(cmd,p,'research',0,a,b,2,2,r,facts,research,false),'PT409','stale first save');
  perform tests.throws(format(cmd,p,'research',1,a,b,2,2,backup,facts,research,true),'PT409','cannot swap roots on approval');
  perform tests.throws(format(cmd,p,'research',1,a,c,2,2,h,facts,research,true),'PT409','cannot swap participants');
  closed:=public.concern_approve(p,b,1,'resolve','Found proof',0,r,r);
  perform tests.throws(format(cmd,p,'research',1,a,b,2,2,r,facts,research,true),'PT409','root resolved after draft');
  reopened:=public.concern_approve(p,b,1,'reopen','New results',40,r,closed);
  perform tests.throws(format(cmd,p,'research',1,a,b,2,2,reopened,facts,research,false),'PT409','must select root, not a later entry');

  perform tests.claims('committer');
  perform tests.throws(format(cmd,p,'research',1,a,b,2,2,r,facts,research,true),'42501','no non-director approval');
  perform tests.throws(format(cmd,p,'research',1,a,b,2,2,r,facts,research,false),'42501','no non-director draft');
  perform tests.ok(not exists(select from public.current_relationship_frames where project_id=p)
    and not exists(select from public.approved_character_rules where project_id=p),'private draft and 9.1 sources protected');
  perform tests.claims('dir');
  research:=jsonb_set(jsonb_set(research,'{hub,behavior}','"explain"'),'{other,behavior}','"challenge"');
  perform tests.ok(public.relationship_frame_save(p,'research',1,a,b,2,2,r,facts,research,true)=2,
    'edited choices approved in one pass after root reopens');
  perform tests.throws(format(cmd,p,'research',1,a,b,2,2,r,facts,research,true),'PT409','stale approval');
  perform public.relationship_frame_save(p,'research',2,a,b,2,2,r,facts,research,false);
  perform public.character_rules_save(p,b,2,1,1,ruleset,notes,false);
  perform tests.ok((select revision=3 and status='draft' from public.current_relationship_frames where project_id=p)
    and (select revision=2 and policy=research from public.approved_relationship_frames where project_id=p)
    and (select revision=2 from public.approved_character_rules where character_id=b),
    'drafts in either ledger leave the last approved frame in use');

  perform public.relationship_frame_save(p,'home',0,b,c,2,2,h,facts,home,false);
  perform tests.throws(format(cmd,p,'home',1,b,c,2,2,h,facts,home,true),'PT409','one hub across both pairs');
  perform public.relationship_frame_save(p,'home',1,a,b,2,2,r,facts,home,false);
  perform tests.throws(format(cmd,p,'home',2,a,b,2,2,r,facts,home,true),'PT409','different partners required');
  perform public.relationship_frame_save(p,'home',2,a,c,2,2,fading,facts,home,false);
  perform public.sim_day_close(p,1);
  perform tests.throws(format(cmd,p,'home',3,a,c,2,2,fading,facts,home,true),'PT409','fade to zero cancels eligibility');
  perform public.relationship_frame_save(p,'home',3,a,c,2,2,h,facts,home,false);
  perform public.relationship_frame_save(p,'home',4,a,c,2,2,h,facts,home,true);
  perform tests.ok((select count(*)=2 from public.approved_relationship_frames where project_id=p),
    'both pairs available on day two with day one approvals');
  perform tests.claims('committer');
  perform tests.ok(not exists(select from public.approved_relationship_frames where project_id=p)
    and not exists(select from public.relationship_frame_versions where project_id=p),'director-only frame history');
  perform tests.claims('dir');
end $$;
reset role;
set local role service_role;
select tests.ok((select count(*)=2 and bool_and(
  to_jsonb(f)-array['project_id','kind','revision','hub_id','other_id','hub_revision','other_revision','concern_id','policy']='{}'::jsonb
  and f.policy is not null and f.policy::text not like '%Private%')
  from public.approved_relationship_frames f where f.project_id=tests.v('rp-film')),
  'worker receives only approved pair codes and their identifiers');
select tests.throws('select facts from public.relationship_frame_versions','42501','no private facts for worker');
select tests.throws('select policy from public.relationship_frame_versions','42501','no draft policy for worker');
select tests.throws('select * from public.current_relationship_frames','42501','no director view for worker');
select tests.throws('select * from public.approved_character_rules','42501','no 9.1 prose for worker');
reset role;
set local role authenticated;
do $$
declare
  p uuid:=tests.v('rp-film'); a uuid:=tests.v('rp-a'); b uuid:=tests.v('rp-b'); c uuid:=tests.v('rp-c');
  r uuid:=tests.v('rp-r'); h uuid:=tests.v('rp-h');
  research public.current_relationship_frames; home public.current_relationship_frames;
  source public.approved_character_rules;
  cmd text:='select public.relationship_frame_save(%L,%L,%L,%L,%L,%L,%L,%L,%L,%L,%L)';
begin
  select * into strict research from public.current_relationship_frames where project_id=p and kind='research';
  select * into strict home from public.current_relationship_frames where project_id=p and kind='home';
  select * into strict source from public.approved_character_rules where project_id=p and character_id=b;
  perform public.character_rules_save(p,b,3,1,2,source.rules,source.knowledge,false);
  perform public.character_rules_save(p,b,4,1,2,source.rules,source.knowledge,true);
  perform tests.ok((select count(*)=1 and bool_and(kind='home') from public.approved_relationship_frames where project_id=p),
    'new partner rule approval invalidates only the old research frame');
  perform tests.throws(format(cmd,p,'research',3,a,b,2,2,r,research.facts,research.policy,true),
    'PT409','stale rules cannot be approved');
  perform tests.throws(format(cmd,p,'research',3,a,b,2,5,r,research.facts,research.policy,true),
    'PT409','changing the submitted revision cannot bypass a new review');
  perform public.relationship_frame_save(p,'research',3,a,b,2,5,r,research.facts,research.policy,false);
  perform public.relationship_frame_save(p,'research',4,a,b,2,5,r,research.facts,research.policy,true);
  perform public.set_character_role(c,'featured');
  perform tests.throws(format(cmd,p,'home',5,a,c,2,2,h,home.facts,home.policy,false),'PT404','inactive partner');
  perform tests.ok(not exists(select from public.approved_relationship_frames where project_id=p and kind='home'),
    'inactive partner is omitted from rehearsal');
  perform public.set_character_role(c,'supporting');
  perform public.character_profile_save(p,a,1,'{"backstory":"Moved to the shore."}');
  perform tests.ok(not exists(select from public.approved_relationship_frames where project_id=p)
    and not exists(select from public.approved_character_rules where character_id=a),
    'hub profile change invalidates both sources without reviving older approvals');
  perform tests.throws(format(cmd,p,'home',5,a,c,2,2,h,home.facts,home.policy,false),'PT409','stale source cannot be reused');
  perform tests.ok((select count(*)=10 and bool_and(saved_by=tests.v('dir'))
      from public.relationship_frame_versions where project_id=p)
    and not exists(select from public.rehearsal_runs where project_id=p)
    and not exists(select from public.sim_state_changes where project_id=p),
    'full version history preserved, no simulation or scoring changes');

  -- Retire an unavailable central character. One valid new pairing must not
  -- leave a conflicting older frame active if the former cast member returns.
  perform public.character_rules_save(p,a,2,2,2,source.rules,source.knowledge,false);
  perform public.character_rules_save(p,a,3,2,2,source.rules,source.knowledge,true);
  perform public.relationship_frame_save(p,'home',5,a,c,4,2,h,home.facts,home.policy,false);
  perform public.relationship_frame_save(p,'home',6,a,c,4,2,h,home.facts,home.policy,true);
  perform public.set_character_role(a,'featured');
  perform public.relationship_frame_save(p,'research',5,c,b,2,5,r,research.facts,research.policy,false);
  perform public.relationship_frame_save(p,'research',6,c,b,2,5,r,research.facts,research.policy,true);
  perform public.set_character_role(a,'protagonist');
  perform tests.ok((select count(*)=1 and bool_and(kind='research' and hub_id=c)
    from public.approved_relationship_frames where project_id=p),'returning actor cannot revive an incompatible older pair');
end $$;
reset role;
select n,passed,label,detail from tests.results order by n;
do $$ begin
  if exists(select from tests.results where not passed) then raise exception 'Relationship frame tests failed'; end if;
end $$;
rollback;
