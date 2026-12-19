\set ON_ERROR_STOP 1
reset role;
delete from tests.results;
select tests.claims('dir');
set role authenticated;
select tests.put('film',public.create_project('Dynamics','x'));
select tests.put('a',public.create_entity(tests.v('film'),'character','A','{"summary":"x"}'));
reset role;
update public.entities set metadata='{"cast_role":"supporting"}' where id=tests.v('a');
set role authenticated;
select tests.put('rule',public.sim_rule_save(tests.v('film'),null,jsonb_build_object(
 'family','character','character_id',tests.v('a'),'when_text','A warning arrives','stress',1,'happiness',-1)));
select tests.put('fear',public.concern_approve(tests.v('film'),tests.v('a'),1,'open','Origin',60,
 p_kind=>'Fear',p_title=>'Safety',p_settle_when=>'Audit',p_fade=>2));
-- FOR UPDATE / FOR SHARE and incidental writes would fail in this transaction.
begin read only;
select public.emotion_review(tests.v('film'),tests.v('a'),1)->'preview' is not null;
select public.emotion_review(tests.v('film'),tests.v('a'),1,
  jsonb_build_object('mode','trigger','id',tests.v('rule')))->'preview' is not null;
commit;
do $$
declare p uuid:=tests.v('film'); a uuid:=tests.v('a'); choice jsonb:=jsonb_build_object('mode','trigger','id',tests.v('rule'));
 preview jsonb; saved jsonb; opening integer;
begin
 perform tests.ok(public.emotion_review(p,a,1)#>>'{preview,ds}'='0','no opening recovery');
 preview:=public.emotion_review(p,a,1,choice)->'preview';
 opening:=(preview->>'stress')::integer;
 perform tests.ok(public.temperament_save(p,a,1,0,15,5,20,70,'Vigilant')=1,'save before any beat');
 perform tests.throws(format('select public.temperament_save(%L,%L,1,0,15,5,20,70,%L)',p,a,'Late'),'P0001','stale editor');
 perform tests.throws(format('select public.emotion_review(%L,%L,1,%L,%L,%L)',p,a,choice,preview,'test'),'P0001','profile edit invalidates preview');
 preview:=public.emotion_review(p,a,1,choice)->'preview';
 perform tests.ok((preview->>'stress')::integer=opening and preview->>'baseStress'='15'
    and preview->>'threshold'='70','resting scores separate from opening');
 perform tests.ok(preview->>'ds'='7' and preview->>'dh'='-7' and preview->>'burden'='4','independent reaction and fear target');
 perform tests.throws(format('select public.emotion_review(%L,%L,1,%L,%L,%L)',p,a,choice,preview-'source','test'),'P0001','reject stale preview');
 saved:=public.emotion_review(p,a,1,choice,preview,'Private reason');
 perform tests.ok(public.temperament_save(p,a,1,1,10,0,25,65,'Revised')=2,'edit after approval');
 perform tests.ok(public.emotion_review(p,a,1)#>>'{saved,threshold}'='70'
   and public.emotion_review(p,a,1)#>>'{profile,threshold}'='65','beat snapshot preserved');
 perform tests.ok(exists(select from public.sim_state_changes where character_id=a and d_stress=7 and note='Director-approved emotional beat'),'generic score');
 perform tests.throws(format('select public.emotion_review(%L,%L,1,%L,%L,%L)',p,a,choice,preview,'test'),'P0001','one approval');
 perform public.emotion_review(p,a,1,jsonb_build_object('mode','withdraw','id',saved->>'id'));
 perform tests.ok(not exists(select from public.sim_state_changes where character_id=a),'withdrawal removes score');
 perform tests.ok(exists(select from public.emotional_beats where character_id=a and withdrawn_at is not null),'audit retained');
 -- Repeat at a boundary. Withdrawing -14 after a +10 adjustment would leave 108.
 perform public.sim_state_set(p,a,98,0,null);
 choice:=choice || '{"stress":-2,"happiness":0}'::jsonb;
 preview:=public.emotion_review(p,a,1,choice)->'preview';
 saved:=public.emotion_review(p,a,1,choice,preview,'Relief');
 perform tests.ok(public.sim_state_set(p,a,94,0,'Later decision')='adjusted','later score');
 perform tests.ok(exists(select from public.sim_state_changes where character_id=a and day=1 and d_stress=10),'adjustment on open day');
 perform tests.throws(format('select public.emotion_review(%L,%L,1,%L)',p,a,
   jsonb_build_object('mode','withdraw','id',saved->>'id')),'P0001','cannot withdraw under a later change');
 perform tests.ok((select stress from public.sim_state_of(p,a))=94,'score retained');
 perform public.sim_day_close(p,1);
 perform tests.ok((public.emotion_review(p,a,2)#>>'{preview,ds}')::int<0,'recovery remains available');
 perform public.sim_state_set(p,a,80,0,'Next day');
 perform tests.ok(exists(select from public.sim_state_changes where character_id=a and day=2 and d_stress=-14)
  and (public.emotion_review(p,a,2)#>>'{preview,busy}')::boolean,'new adjustment leaves closed day intact and prevents duplicate scoring');
end $$;
reset role;
insert into public.project_members(project_id,user_id,project_role,access_level,accepted_at)
values(tests.v('film'),tests.v('committer'),'collaborator','commit',now());
select tests.claims('committer');
set role authenticated;
select tests.ok(not exists(select from public.character_temperaments),'private temperament');
select tests.throws(format('select public.temperament_save(%L,%L,1,2,0,0,20,60,%L)',tests.v('film'),tests.v('a'),'Attempt'),'42501','private edits');
select tests.ok(not exists(select from public.emotional_beats),'private');
select tests.throws(format('select public.emotion_review(%L,%L,1)',tests.v('film'),tests.v('a')),'42501','director only');
reset role;
select n,label from tests.results where not passed;
do $$ begin if exists(select from tests.results where not passed) then raise exception 'Dynamics tests failed'; end if; end $$;
