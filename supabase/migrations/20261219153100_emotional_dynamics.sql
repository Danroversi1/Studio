-- Private, director-reviewed story beats. Only the numerical change and a generic
-- attribution travel into the shared simulation. No daily mood or baseline writes.
begin;
create table public.emotional_beats (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects on delete cascade,
 character_id uuid not null references public.entities on delete cascade,
 day int not null check(day>0),
 detail jsonb not null,
 note text not null check(length(btrim(note)) between 1 and 400),
 change_id uuid not null,
 approved_by uuid not null, approved_at timestamptz not null default now(),
 withdrawn_at timestamptz, withdrawn_by uuid,
 check((withdrawn_at is null)=(withdrawn_by is null))
);
create unique index emotional_once on public.emotional_beats(character_id,day) where withdrawn_at is null;
alter table public.emotional_beats enable row level security;
revoke all on public.emotional_beats from public,anon,authenticated;
grant select on public.emotional_beats to authenticated;
create policy emotional_read on public.emotional_beats for select to authenticated
 using ((public.my_project_capabilities(project_id)->>'can_approve_canonical')::boolean);

-- One calculation for reading, previewing and approving. No client-supplied totals.
create function public.emotion_review(p_project uuid,p_character uuid,p_day int,
 p_choice jsonb default '{}',p_expected jsonb default null,p_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid; person text; voice text; s int; h int; base_s int; base_h int; raw_s bigint; raw_h bigint;
 ds int:=0; dh int:=0; rate int; threshold int; burden int; temper public.character_temperaments; profile jsonb;
 rules jsonb; contacts jsonb; fears jsonb; selected jsonb; result jsonb;
 mode text:=coalesce(p_choice->>'mode','quiet'); busy boolean; saved public.emotional_beats; cid uuid;
begin
 uid:=public.studio_require(p_project,4,'review emotional dynamics');
 if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true
 then raise exception 'Director required' using errcode='42501'; end if;
 -- Previews are advisory and may run in a read-only transaction. Approvals repeat
 -- all reads while holding the writer locks and compare the complete preview.
 if p_expected is not null or mode='withdraw' then
  perform public.sim_settings_row(p_project);
  perform 1 from public.sim_settings where project_id=p_project for update;
  perform 1 from public.entities where project_id=p_project and id=p_character for update;
  perform 1 from public.sim_char_states where project_id=p_project and character_id=p_character for share;
 end if;
 if p_day is null or p_day<1 or public.timeline_world_day(p_project) is distinct from p_day then
  raise exception 'Day changed'; end if;
 select name into person from public.entities where project_id=p_project and id=p_character
 and kind='character' and archived_at is null and status<>'archived'
 and metadata->>'cast_role' in ('protagonist','antagonist','supporting');
 if not found then raise exception 'Tracked character required'; end if;
 select * into saved from public.emotional_beats where project_id=p_project and character_id=p_character
 and day=p_day and withdrawn_at is null;
 if mode='withdraw' then
  if saved.id is null or saved.id::text is distinct from p_choice->>'id' then raise exception 'Beat changed'; end if;
  -- Approval requires an unscored day. Any other score depends on the approved state.
  if exists (select 1 from public.sim_state_changes where project_id=p_project
    and character_id=p_character and day=p_day and id<>saved.change_id)
  then raise exception 'Later score exists'; end if;
  delete from public.sim_state_changes where id=saved.change_id and project_id=p_project
   and character_id=p_character and day=p_day and kind='director' and event_id is null
   and created_by=saved.approved_by and d_stress=(saved.detail->>'ds')::int
   and d_happiness=(saved.detail->>'dh')::int;
  if not found then raise exception 'Ledger changed'; end if;
  update public.emotional_beats set withdrawn_at=now(),withdrawn_by=uid where id=saved.id;
  return jsonb_build_object('withdrawn',true);
 end if;
 select start_stress,start_happiness into base_s,base_h from public.sim_char_states
 where character_id=p_character and project_id=p_project;
 base_s:=coalesce(base_s,0); base_h:=coalesce(base_h,0);
 select * into temper from public.character_temperaments
 where project_id=p_project and character_id=p_character and day<=p_day
 order by version desc limit 1;
 rate:=coalesce(temper.recovery,20);
 threshold:=coalesce(temper.threshold,60);
 profile:=jsonb_build_object('version',coalesce(temper.version,0),
   'stress',coalesce(temper.stress,base_s),'happiness',coalesce(temper.happiness,base_h),
   'recovery',rate,'threshold',threshold,'rationale',coalesce(temper.rationale,''));
 if saved.id is not null then
  if p_expected is not null then raise exception 'Already approved'; end if;
  return jsonb_build_object('saved',saved.detail,'note',saved.note,'id',saved.id,'name',person,'profile',profile);
 end if;
 select confirmed->>'stress_voice' into voice from public.character_profiles
 where entity_id=p_character and project_id=p_project;
 select base_s+coalesce(sum(d_stress),0),base_h+coalesce(sum(d_happiness),0),coalesce(bool_or(day=p_day),false)
 into raw_s,raw_h,busy from public.sim_state_changes
 where project_id=p_project and character_id=p_character and day<=p_day;
 s:=greatest(-100,least(100,raw_s)); h:=greatest(-100,least(100,raw_h));

 -- Only recovery uses the resting scores. The ledger still starts at the opening scores.
 base_s:=(profile->>'stress')::integer;
 base_h:=(profile->>'happiness')::integer;
 -- Tonight's carry depends on the two strongest unresolved fears, never on article count.
 with latest as (
  select distinct on(root_id) * from public.character_concerns where character_id=p_character
  and project_id=p_project and day<=p_day and withdrawn_at is null order by root_id,day desc,seq desc
 ), levels as (
  select r.title,l.id,greatest(0,l.intensity-r.fade*(p_day-l.day)) as level
  from latest l join public.character_concerns r on r.id=l.root_id and r.project_id=p_project
   and r.character_id=p_character and r.withdrawn_at is null
  where r.kind='Fear' and l.action<>'resolve'
 )
 select coalesce(jsonb_agg(to_jsonb(t) order by level desc,id),'[]'),least(12,round(coalesce(sum(level),0)/15.0))
 into fears,burden from (select * from levels where level>0 order by level desc,id limit 2) t;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'version',version,'label',when_text,'tendency',tend_text,'relief',relief_text,
   'stress',stress,'happiness',happiness) order by when_text,id),'[]') into rules
 from public.sim_rules where project_id=p_project and character_id=p_character and family='character'
 and enabled and archived_at is null and effective_day<=p_day;
 -- Trust is directional. Use a same-day exchange and the partner's opening stress.
 -- An existing transfer for this pair rules out another one.
 with recent as (
  select distinct on(partner) id,partner,trust,reason from public.relationship_arcs
  where project_id=p_project and speaker=p_character and day=p_day order by partner,seq desc
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'label',e.name,'trust',a.trust,'reason',a.reason,
   'opening',greatest(-100,least(100,coalesce(st.start_stress,0)+coalesce((
     select sum(d_stress) from public.sim_state_changes where project_id=p_project
       and character_id=a.partner and day<p_day),0)))) order by e.name,a.id),'[]') into contacts
 from recent a join public.entities e on e.id=a.partner and e.project_id=p_project
 left join public.sim_char_states st on st.character_id=a.partner and st.project_id=p_project
 where e.kind='character' and e.status<>'archived' and e.archived_at is null
 and e.metadata->>'cast_role' in ('protagonist','antagonist','supporting') and a.trust>=50
 and not exists(select 1 from public.relationship_arcs x where x.project_id=p_project
  and x.day=p_day and x.speaker=p_character and x.partner=a.partner and x.stress_delta<>0);

 if mode='quiet' then
  if not busy and p_day>1 and rate>0 then
   ds:=sign(least(100,base_s+burden)-s)*ceil(abs(least(100,base_s+burden)-s)*rate/100.0);
   dh:=sign(base_h-h)*ceil(abs(base_h-h)*rate/100.0);
  end if;
 elsif mode='trigger' then
  select value into selected from jsonb_array_elements(rules) where value->>'id'=p_choice->>'id';
  if selected is null or busy then raise exception 'Rule unavailable or day already scored'; end if;
  ds:=coalesce((p_choice->>'stress')::int,(selected->>'stress')::int,0);
  dh:=coalesce((p_choice->>'happiness')::int,(selected->>'happiness')::int,0);
  if ds not between -2 and 2 or dh not between -2 and 2 or (ds=0 and dh=0) then raise exception 'Choose a response'; end if;
  ds:=ds*7; dh:=dh*7;
 elsif mode='contact' then
  select value into selected from jsonb_array_elements(contacts) where value->>'id'=p_choice->>'id';
  if selected is null or busy then raise exception 'Exchange unavailable or day already scored'; end if;
  ds:=greatest(-10,least(10,round(((selected->>'opening')::int-s)*(selected->>'trust')::int/1000.0)));
 else raise exception 'Unknown response'; end if;
 -- Do not turn a capped display value into a misleading applied delta.
 if raw_s<>s or raw_h<>h then ds:=0; dh:=0; busy:=true; end if;
 ds:=greatest(-100,least(100,s+ds))-s; dh:=greatest(-100,least(100,h+dh))-h;
 result:=jsonb_build_object('name',person,'character',p_character,'day',p_day,'mode',mode,'source',selected,'revision',(select count(*) from public.emotional_beats where character_id=p_character and day=p_day),
  'profileVersion',coalesce(temper.version,0),'stress',s,'happiness',h,'baseStress',base_s,'baseHappiness',base_h,'rate',rate,'threshold',threshold,
  'fears',fears,'burden',burden,'busy',busy,'ds',ds,'dh',dh,'voice',voice);
 if p_expected is null then return jsonb_build_object('preview',result,'profile',profile,'rules',rules,'contacts',contacts); end if;
 if result is distinct from p_expected or busy or (ds=0 and dh=0) then raise exception 'Preview changed or no movement'; end if;
 if nullif(btrim(p_note),'') is null or length(p_note)>400 then raise exception 'Reason required'; end if;
 insert into public.sim_state_changes(project_id,character_id,day,kind,d_stress,d_happiness,note,created_by)
 values(p_project,p_character,p_day,'director',ds,dh,'Director-approved emotional beat',uid) returning id into cid;
 insert into public.emotional_beats(project_id,character_id,day,detail,note,change_id,approved_by)
 values(p_project,p_character,p_day,result,btrim(p_note),cid,uid) returning id into cid;
 return jsonb_build_object('saved',result,'profile',profile,'note',btrim(p_note),'id',cid,'name',person);
end $$;
revoke all on function public.emotion_review(uuid,uuid,int,jsonb,jsonb,text) from public,anon;
grant execute on function public.emotion_review(uuid,uuid,int,jsonb,jsonb,text) to authenticated;
-- Director adjustments must use the same open day as the reviewer. Previously they
-- landed on the last closed day, changing the partner's opening stress retroactively.
create or replace function public.sim_state_set(p_project uuid, p_character uuid, p_stress integer, p_happiness integer, p_note text)
returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_s integer := greatest(-100, least(100, coalesce(p_stress, 0))); v_h integer := greatest(-100, least(100, coalesce(p_happiness, 0)));
        cur record; v_day integer;
begin
  v_uid := public.studio_require(p_project, 3, 'change the simulation');
  perform public.character_check(p_project, p_character);
  perform public.sim_settings_row(p_project);
  select clock_day + 1 into strict v_day from public.sim_settings where project_id=p_project for update;
  perform 1 from public.entities where project_id=p_project and id=p_character for update;
  if not exists (select 1 from public.sim_state_changes where character_id = p_character) then
    insert into public.sim_char_states (character_id, project_id, start_stress, start_happiness, updated_by)
    values (p_character, p_project, v_s, v_h, v_uid)
    on conflict (character_id) do update set start_stress = excluded.start_stress, start_happiness = excluded.start_happiness, updated_by = v_uid, updated_at = now();
    return 'start';
  end if;
  -- History exists: never rewrite it. Record a present-day intervention instead.
  select * into cur from public.sim_current_state(p_character);
  if cur.stress = v_s and cur.happiness = v_h then return 'unchanged'; end if;
  insert into public.sim_state_changes (project_id, character_id, day, kind, d_stress, d_happiness, note, created_by)
  values (p_project, p_character, v_day, 'director', v_s - cur.stress, v_h - cur.happiness, nullif(left(btrim(coalesce(p_note, '')), 500), ''), v_uid);
  return 'adjusted';
end $$;
commit;
