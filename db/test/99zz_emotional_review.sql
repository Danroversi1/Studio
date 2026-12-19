-- A quiet-day batch is one director decision, with individually correctable beats.
\set ON_ERROR_STOP 1
reset role;
delete from tests.results;
select tests.claims('dir');
set role authenticated;
select tests.put('film',public.create_project('Cast review','x'));
select tests.put('other',public.create_project('Other cast','x'));
reset role;
insert into public.project_members(project_id,user_id,project_role,access_level,accepted_at)
values(tests.v('film'),tests.v('committer'),'collaborator','commit',now());
set role authenticated;

do $$
declare
 p uuid:=tests.v('film'); other_film uuid:=tests.v('other');
 film uuid; person uuid; i integer; cast_ids uuid[]:='{}';
 a jsonb; b jsonb; c jsonb; d jsonb; foreign_preview jsonb; selected jsonb;
 call_sql text:='select public.emotion_approve_quiet(%L,2,%L,%L)';
 reason text:='Time apart'; saved_id uuid; roster jsonb;
begin
 -- Two selected, one unselected, one already at rest, one in another film.
 for i in 1..5 loop
   film:=case when i=5 then other_film else p end;
   person:=public.create_entity(film,'character','Member '||i,'{"summary":"x"}');
   cast_ids:=array_append(cast_ids,person);
   perform public.set_character_role(person,'supporting');
   perform public.sim_state_set(film,person,40,0,null);
   if i<>4 then
     perform public.temperament_save(film,person,1,0,10,10,20,60,'Patient');
   end if;
 end loop;
 perform tests.throws(format('select public.emotion_approve_quiet(%L,1,%L,%L)',p,
   jsonb_build_array(public.emotion_review(p,cast_ids[1],1)->'preview'),reason),'P0001','no first-day recovery');
 perform public.sim_day_close(p,1);
 perform public.sim_day_close(other_film,1);
 -- Arrange a valid write before the stale one in the RPC's UUID lock order.
 if cast_ids[2]<cast_ids[1] then
   cast_ids:=array[cast_ids[2],cast_ids[1],cast_ids[3],cast_ids[4],cast_ids[5]];
 end if;
 a:=public.emotion_review(p,cast_ids[1],2)->'preview';
 b:=public.emotion_review(p,cast_ids[2],2)->'preview';
 c:=public.emotion_review(p,cast_ids[3],2)->'preview';
 d:=public.emotion_review(p,cast_ids[4],2)->'preview';
 foreign_preview:=public.emotion_review(other_film,cast_ids[5],2)->'preview';
 selected:=jsonb_build_array(a,b);
 roster:=public.emotion_cast(p);
 perform tests.ok(roster->>'day'='2' and jsonb_array_length(roster->'rows')=4
   and roster->'rows' @> jsonb_build_array(jsonb_build_object('character',cast_ids[1],'preview',a)),
   'cast returns only this film and its exact previews');
 perform tests.throws(format(call_sql,p,'[]',reason),'P0001','empty selection');
 perform tests.throws(format(call_sql,p,jsonb_build_array(a,a),reason),'P0001','duplicate person');
 perform tests.throws(format(call_sql,p,(select jsonb_agg(a) from generate_series(1,51)),reason),'P0001','over batch limit');
 perform tests.throws(format(call_sql,p,selected,'   '),'P0001','blank reason');
 perform tests.throws(format(call_sql,p,selected,repeat('x',401)),'P0001','reason too long');
 perform tests.throws(format(call_sql,p,jsonb_build_array(a||'{"mode":"trigger"}'),reason),'P0001','no rule reactions');
 perform tests.throws(format(call_sql,p,jsonb_build_array(a||'{"mode":"contact"}'),reason),'P0001','no trusted exchanges');
 perform tests.throws(format(call_sql,p,jsonb_build_array(a||'{"ds":99}'),reason),'P0001','tampered scores');
 perform tests.throws(format(call_sql,p,jsonb_build_array(d),reason),'P0001','no movement');
 perform tests.throws(format(call_sql,p,jsonb_build_array(foreign_preview),reason),'P0001','other film');
 perform public.set_character_role(cast_ids[3],'featured');
 perform tests.throws(format(call_sql,p,jsonb_build_array(c),reason),'P0001','no longer tracked');
 perform public.set_character_role(cast_ids[3],'supporting');
 perform tests.claims('committer');
 perform tests.throws(format('select public.emotion_cast(%L)',p),'42501','cast restricted to director');
 perform tests.throws(format(call_sql,p,selected,reason),'42501','director required even for a valid selection');
 perform tests.claims('dir');

 -- The second character still has the same delta, but the profile version changed.
 perform public.temperament_save(p,cast_ids[2],2,1,10,10,20,60,'More precise explanation');
 perform tests.throws(format(call_sql,p,selected,reason),'P0001','second preview stale');
 perform tests.ok(not exists(select from public.emotional_beats where project_id in (p,other_film))
   and not exists(select from public.sim_state_changes where project_id in (p,other_film)),
   'rejected batches leave no partial score or private beat');

 b:=public.emotion_review(p,cast_ids[2],2)->'preview';
 selected:=jsonb_build_array(a,b);
 perform tests.ok(public.emotion_approve_quiet(p,2,selected,reason)=2,'two selected characters approved');
 perform tests.ok((select count(*)=2 and bool_and(day=2 and note=reason and detail in (a,b))
   from public.emotional_beats where project_id=p),'both private decisions match their previews');
 perform tests.ok((select count(*)=2 and bool_and(day=2 and character_id in (cast_ids[1],cast_ids[2])
   and d_stress=-6 and d_happiness=2 and note='Director-approved emotional beat')
   from public.sim_state_changes where project_id=p),'exact deltas and generic credit for selected cast only');
 perform tests.throws(format(call_sql,p,selected,reason),'P0001','replay rejected');
 select id into strict saved_id from public.emotional_beats where project_id=p and character_id=cast_ids[1];
 perform public.emotion_review(p,cast_ids[1],2,jsonb_build_object('mode','withdraw','id',saved_id));
 perform tests.ok((select count(*)=1 and bool_and(character_id=cast_ids[2]) from public.sim_state_changes where project_id=p)
   and exists(select from public.emotional_beats where id=saved_id and withdrawn_at is not null)
   and public.emotion_review(p,cast_ids[2],2)->'saved'=b,'withdraw only one beat and keep its audit');
 perform tests.throws(format(call_sql,p,jsonb_build_array(a),reason),'P0001','withdrawn preview cannot be replayed');
 perform tests.ok(public.emotion_review(p,cast_ids[3],2)->'preview'=c,'unselected character unchanged');

 perform public.sim_state_set(p,cast_ids[2],12,15,'Later decision');
 roster:=public.emotion_cast(p);
 perform tests.ok(roster->'rows' @> jsonb_build_array(jsonb_build_object(
   'character',cast_ids[2],'approved','quiet','preview',null,'stress',12,'happiness',15))
   and strpos(roster::text,reason)=0 and strpos(roster::text,'More precise explanation')=0,
   'approved row shows the latest score and omits private notes and rationale');

 perform public.sim_day_close(p,2);
 perform tests.throws(format(call_sql,p,jsonb_build_array(c),reason),'P0001','day changed before approval');
 b:=public.emotion_review(p,cast_ids[2],3)->'preview';
 perform public.sim_state_set(p,cast_ids[2],18,12,'Day three decision');
 perform tests.throws(format('select public.emotion_approve_quiet(%L,3,%L,%L)',p,
   jsonb_build_array(b),reason),'P0001','manual change blocks batch approval');
end $$;
begin read only;
select jsonb_array_length(public.emotion_cast(tests.v('film'))->'rows');
commit;
reset role;
select n,label,detail from tests.results where not passed;
do $$ begin if exists(select from tests.results where not passed) then raise exception 'Cast review tests failed'; end if; end $$;
