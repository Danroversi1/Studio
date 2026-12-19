-- One director-only read and one atomic command. Keep all scoring in emotion_review.
begin;

create function public.emotion_cast(p_project uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  story_day int;
  person record;
  review jsonb;
  preview jsonb;
  current_s int;
  current_h int;
  roster jsonb := '[]';
begin
  perform public.studio_require(p_project,4,'review the cast');
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true
  then raise exception 'Director required' using errcode='42501'; end if;

  story_day := public.timeline_world_day(p_project);
  for person in select id,name,metadata->>'cast_role' as role from public.entities
    where project_id=p_project and kind='character' and archived_at is null and status<>'archived'
      and metadata->>'cast_role' in ('protagonist','antagonist','supporting')
    order by name,id
  loop
    review := public.emotion_review(p_project,person.id,story_day);
    preview := review->'preview';
    if review ? 'saved' then
      -- The approval snapshot may predate another score on this day.
      select greatest(-100,least(100,coalesce(st.start_stress,0)+coalesce(ch.s,0))),
             greatest(-100,least(100,coalesce(st.start_happiness,0)+coalesce(ch.h,0)))
        into current_s,current_h
        from (select sum(d_stress) as s,sum(d_happiness) as h from public.sim_state_changes
              where project_id=p_project and character_id=person.id and day<=story_day) ch
        left join public.sim_char_states st on st.project_id=p_project and st.character_id=person.id;
    else
      current_s := (preview->>'stress')::int;
      current_h := (preview->>'happiness')::int;
    end if;
    -- Return the exact preview required for approval. Rules, contacts, profile
    -- rationales, saved notes and past beat details stay out of this view.
    roster := roster || jsonb_build_array(jsonb_build_object(
      'character',person.id,'name',person.name,'role',person.role,
      'stress',current_s,'happiness',current_h,'threshold',review#>'{profile,threshold}',
      'approved',review#>'{saved,mode}','preview',preview));
  end loop;
  return jsonb_build_object('day',story_day,'rows',roster);
end $$;

create function public.emotion_approve_quiet(p_project uuid,p_day int,p_previews jsonb,p_note text)
returns integer language plpgsql security definer set search_path='' as $$
declare
  preview jsonb;
  who uuid;
  seen uuid[] := '{}';
begin
  perform public.studio_require(p_project,4,'approve quiet days');
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true
  then raise exception 'Director required' using errcode='42501'; end if;
  if jsonb_typeof(p_previews) is distinct from 'array' then raise exception 'Invalid selection'; end if;
  if jsonb_array_length(p_previews) not between 1 and 50 then raise exception 'Invalid selection'; end if;
  if p_note is null or p_note !~ '[^[:space:]]' or length(p_note)>400 then raise exception 'Reason required'; end if;
  perform 1 from public.sim_settings where project_id=p_project for update;
  if p_day is null or p_day<2 or p_day is distinct from public.timeline_world_day(p_project)
    then raise exception 'Day changed'; end if;

  -- Any rejection rolls back the whole selection. A successful response retains
  -- an individual author, private note and withdrawal path for every character.
  for preview in select value from jsonb_array_elements(p_previews) order by value->>'character'
  loop
    if preview->>'mode' is distinct from 'quiet' or preview->>'character' is null
    then raise exception 'Invalid selection'; end if;
    begin
      who := (preview->>'character')::uuid;
    exception when invalid_text_representation then raise exception 'Invalid selection';
    end;
    if who=any(seen) then raise exception 'Invalid selection'; end if;
    seen := array_append(seen,who);
    perform public.emotion_review(p_project,who,p_day,'{"mode":"quiet"}',preview,p_note);
  end loop;
  return cardinality(seen);
end $$;

revoke all on function public.emotion_cast(uuid), public.emotion_approve_quiet(uuid,int,jsonb,text) from public,anon;
grant execute on function public.emotion_cast(uuid), public.emotion_approve_quiet(uuid,int,jsonb,text) to authenticated;
commit;
