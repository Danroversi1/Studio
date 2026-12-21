-- A list and its notes are a single transaction. Existing edit RPCs supply the
-- authenticated author, validate each write and create revision 1 as proposed.
begin;
create or replace function public.storyboard_import_shots(p_project uuid, p_title text, p_shots jsonb)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  board uuid; shot uuid; item jsonb; frame jsonb; code text; seen text[] := '{}';
  title_key text := lower(btrim(p_title)); seconds numeric := 0; duration numeric;
begin
  if coalesce(public.studio_level(p_project), 0) < 3 then
    raise exception 'You need edit access to import a storyboard.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_shots) is distinct from 'array' or length(p_shots::text) > 600000 then
    raise exception 'Use a single episode shot list.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_shots) not between 1 and 200 then
    raise exception 'A storyboard needs 1 to 200 shots.' using errcode = '22023';
  end if;

  -- Serialize retries and simultaneous pastes for this project and title.
  perform pg_advisory_xact_lock(hashtextextended(p_project::text || ':' || title_key, 0));
  if exists (select 1 from public.storyboard_sequences
    where project_id = p_project and archived_at is null and lower(btrim(title)) = title_key) then
    raise exception 'This storyboard already exists. Open it or give the new cut a different title.' using errcode = 'PT409';
  end if;
  board := public.storyboard_create(p_project, p_title, '', '{"paths":["text"],"scenes":[],"source":"shot-list"}');
  perform public.storyboard_update(board, null, null, '{"aspect":0.5625}');

  for item in select value from jsonb_array_elements(p_shots) loop
    frame := item -> 'content';
    code := lower(btrim(frame ->> 'shotNumber'));
    if jsonb_typeof(frame) is distinct from 'object'
       or jsonb_typeof(frame -> 'shotNumber') is distinct from 'string' or length(code) not between 1 and 12
       or code = any(seen)
       or jsonb_typeof(frame -> 'action') is distinct from 'string' or length(btrim(frame ->> 'action')) not between 1 and 1200
       or jsonb_typeof(frame -> 'durationS') is distinct from 'number'
       or (item ? 'notes' and jsonb_typeof(item -> 'notes') <> 'string') then
      raise exception 'Each shot needs a unique number, visible action and a duration.' using errcode = '22023';
    end if;
    if frame - array['shotNumber','action','durationS','notice','cameraNotes','dialogue','sound','location','characters','size'] <> '{}'::jsonb then
      raise exception 'Unexpected shot fields.' using errcode = '22023';
    end if;
    seen := array_append(seen, code);
    duration := (frame ->> 'durationS')::numeric;
    if duration not between 0.2 and 60 or duration <> round(duration, 1) then
      raise exception 'Use positive shot lengths in tenths of a second.' using errcode = '22023';
    end if;
    seconds := seconds + duration;
    shot := public.storyboard_shot_save(board, null, frame, 'agent', null, null,
      '{"v":1,"aspect":0.5625,"layers":[]}');
    if coalesce(item ->> 'notes', '') <> '' then
      perform public.storyboard_shot_notes(shot, item ->> 'notes');
    end if;
  end loop;
  if seconds <> 60 then
    raise exception 'The episode must run for exactly 60 seconds.' using errcode = '22023';
  end if;
  return board;
end $$;

revoke all on function public.storyboard_import_shots(uuid, text, jsonb) from public, anon;
grant execute on function public.storyboard_import_shots(uuid, text, jsonb) to authenticated;
commit;
