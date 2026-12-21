-- Director-only restartable rehearsal inputs. No world simulation or canonical changes.
\set ON_ERROR_STOP 1
reset role;
begin;
delete from tests.results;
select tests.ok(not has_function_privilege('anon','public.rehearsal_change_beat(uuid,int,int,jsonb,uuid)','execute')
  and not has_table_privilege('anon','public.rehearsal_beats','select'), 'no anonymous access');
select tests.ok(not has_table_privilege('authenticated','public.rehearsal_beats','insert,update,delete'),
  'no direct writes');
select tests.claims('dir');
set local role authenticated;
select tests.put('film',public.create_project('Rehearsal inputs'));
select tests.put('other',public.create_project('Other film'));
reset role;
insert into public.project_members(project_id,user_id,project_role,access_level,accepted_at)
values(tests.v('film'),tests.v('committer'),'collaborator','commit',now());
set local role authenticated;

do $$
declare
  film uuid := tests.v('film'); other uuid := tests.v('other');
  a uuid := public.create_entity(film,'character','A','{"summary":"x"}');
  b uuid := public.create_entity(film,'character','B','{"summary":"x"}');
  c uuid := public.create_entity(other,'character','C','{"summary":"x"}');
  id1 uuid := gen_random_uuid(); id2 uuid := gen_random_uuid();
  root uuid; link jsonb; first_beat jsonb; second_beat jsonb; bad jsonb; ev uuid;
  fading uuid; resolved uuid; reopened uuid; candidate jsonb;
  day_two text := 'select public.rehearsal_change_beat(%L,2,1,%L,null)';
  add_cmd text := 'select public.rehearsal_change_beat(%L,1,1,%L,null)';
begin
  perform public.set_character_role(a,'supporting');
  perform public.set_character_role(b,'protagonist');
  perform public.set_character_role(c,'antagonist');
  root := public.concern_approve(film,a,1,'open','Opening',70,p_kind=>'Fear',
    p_title=>'A missed deadline',p_settle_when=>'Check the date',p_fade=>0);
  link := jsonb_build_object('actor',a,'concern',root,'reading','responsibility','detail','My promise');
  first_beat := jsonb_build_object('id',id1,'day',30,'basis','fiction','origin','director',
    'text','The gate closes.','intensity',2,'actors',jsonb_build_array(a,b),'links',jsonb_build_array(link));
  second_beat := (first_beat - 'links') || jsonb_build_object('id',id2,'day',1,'actors',jsonb_build_array(b));
  perform tests.ok(public.rehearsal_change_beat(film,1,0,first_beat,null)=1,'first save');
  perform tests.ok((select version=1 and beats=jsonb_build_array(first_beat) from public.rehearsal_beats
    where project_id=film and start_day=1),'reload returns event, label and personal link');
  perform tests.ok(not exists(select from public.sim_events where project_id=film)
    and not exists(select from public.sim_state_changes where project_id=film)
    and (select clock_day=0 from public.sim_settings where project_id=film),'no world event, score or day advance');

  perform tests.claims('committer');
  perform tests.ok(not exists(select from public.rehearsal_beats where project_id=film),'non-director cannot read');
  perform tests.throws(format(add_cmd,film,second_beat),'42501','non-director cannot save');
  perform tests.claims('outsider');
  perform tests.ok(not exists(select from public.rehearsal_beats where project_id=film),'other users cannot read');
  perform tests.throws(format(add_cmd,film,second_beat),'PT404','other users cannot save');
  perform tests.claims('dir');
  perform tests.throws(format('select public.rehearsal_change_beat(%L,1,0,%L,null)',film,second_beat),
    'PT409','stale initial save');
  perform tests.throws(format('select public.rehearsal_change_beat(%L,1,1,%L,%L)',film,second_beat,id1),
    '22023','reject add and remove together');
  perform tests.throws(format(add_cmd,film,second_beat||jsonb_build_object('id',id1)),'PT409','duplicate event id');
  perform tests.throws(format(add_cmd,film,second_beat||'{"day":30}'),'PT409','same participant and day');
  foreach bad in array array[
    '{"origin":"simulation"}'::jsonb, '{"basis":"source"}', '{"sources":[]}', '{"day":31}', '{"day":0}',
    '{"day":1.5}', '{"day":"1"}', '{"intensity":4}', '{"intensity":null}', '{"id":"invalid"}',
    '{"text":"  "}', jsonb_build_object('text',repeat('a',601)), '{"actors":[]}', '{"actors":[null]}',
    jsonb_build_object('actors',jsonb_build_array(b,b)), jsonb_build_object('actors',jsonb_build_array(c)),
    jsonb_build_object('links',jsonb_build_array(link)),
    jsonb_build_object('actors',jsonb_build_array(a),'links',jsonb_build_array(link,link)),
    jsonb_build_object('links',jsonb_build_array(link||jsonb_build_object('actor',b))),
    jsonb_build_object('actors',jsonb_build_array(a),'links',jsonb_build_array(link||'{"reading":"other"}')),
    jsonb_build_object('actors',jsonb_build_array(a),'links',jsonb_build_array(link||'{"detail":"  "}')),
    jsonb_build_object('actors',jsonb_build_array(a),'links',jsonb_build_array(link||jsonb_build_object('detail',repeat('x',161))))
  ] loop
    perform tests.throws(format(add_cmd,film,second_beat||bad),'22023','reject invalid input '||left(bad::text,80));
  end loop;

  ev := public.sim_event_add(film,jsonb_build_object('title','Message','characters',
    jsonb_build_array(jsonb_build_object('character_id',a,'d_stress',10))),null);
  perform public.sim_event_decide(film,ev,'approve',1);
  perform tests.throws(format(add_cmd,film,second_beat||jsonb_build_object('actors',jsonb_build_array(a))),
    'PT409','protect the approved opening score');
  perform tests.ok(public.rehearsal_change_beat(film,1,1,second_beat,null)=2,'failed edits left version intact');
  perform tests.ok((select beats=jsonb_build_array(second_beat,first_beat) from public.rehearsal_beats
    where project_id=film and start_day=1),'sort by story day without losing the first event');
  perform public.concern_approve(film,a,1,'withdraw','Reconsider',0,root,root);
  perform tests.ok(public.rehearsal_change_beat(film,1,2,null,id1)=3,'removable after linked concern withdrawal');
  perform tests.throws(format('select public.rehearsal_change_beat(%L,1,2,null,%L)',film,id2),
    'PT409','a stale tab cannot remove another event');
  perform tests.throws(format('select public.rehearsal_change_beat(%L,1,3,null,%L)',film,id1),
    'PT409','missing event cannot be removed');
  perform tests.ok(public.rehearsal_change_beat(film,1,3,null,id2)=4,'remove last event');
  perform tests.ok((select beats='[]' and version=4 from public.rehearsal_beats where project_id=film),
    'an empty rehearsal retains its version');
  perform tests.ok(public.rehearsal_change_beat(film,1,4,second_beat,null)=5,'restore selected beat');
  fading := public.concern_approve(film,a,1,'open','Pressure',15,p_kind=>'Fear',
    p_title=>'Losing support',p_settle_when=>'Reach agreement',p_fade=>5);
  perform public.sim_day_close(film,1);
  perform tests.throws(format('select public.rehearsal_change_beat(%L,1,5,null,%L)',film,id2),
    'PT409','old rehearsal is no longer editable');
  perform tests.ok(public.rehearsal_change_beat(film,2,0,second_beat||'{"day":2}',null)=1,'fresh start on day two');
  perform tests.ok((select count(*)=2 and bool_or(start_day=1 and beats=jsonb_build_array(second_beat))
    from public.rehearsal_beats where project_id=film),'old rehearsal still visible');

  candidate := jsonb_build_object('id',id1,'day',4,'basis','fiction','origin','director',
    'text','The vote is postponed.','intensity',2,'actors',jsonb_build_array(a),
    'links',jsonb_build_array(link||jsonb_build_object('concern',fading)));
  perform tests.throws(format(day_two,film,candidate),'22023','level reaches zero on the event day');
  resolved := public.concern_approve(film,a,2,'resolve','Closing',0,fading,fading);
  perform tests.throws(format(day_two,film,candidate||'{"day":2}'),'22023','latest approved action resolved the concern');
  reopened := public.concern_approve(film,a,2,'reopen','New vote',20,fading,resolved);
  perform tests.throws(format(day_two,film,candidate||'{"day":6}'),'22023','fade restarts on the reopening day');
  perform public.concern_approve(film,a,2,'withdraw','Reopen later',0,fading,reopened);
  perform tests.throws(format(day_two,film,candidate||'{"day":3}'),'22023','ignore withdrawn reopening');
  perform public.concern_approve(film,a,2,'reopen','Another vote',20,fading,resolved);
  perform tests.ok(public.rehearsal_change_beat(film,2,1,candidate||'{"day":5}',null)=2,
    'same-day latest valid reopening is still active one day before fading out');
end $$;
reset role;
select n, passed, label, detail from tests.results order by n;
do $$ begin
  if exists(select from tests.results where not passed) then raise exception 'Rehearsal event tests failed'; end if;
end $$;
rollback;
