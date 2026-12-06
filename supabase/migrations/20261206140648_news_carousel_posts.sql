-- STUDIO — news carousels ("dialogue"): two characters, drafted by OpenAI and edited by
-- Claude. Same table and flow; a third format. Needs a second character and a little more
-- budget headroom (three model calls at most).
begin;

alter table public.character_posts drop constraint if exists character_posts_format_check;
alter table public.character_posts add constraint character_posts_format_check check (format in ('carousel', 'conversation', 'dialogue'));

create or replace function public.post_request(p_project uuid, p_character uuid, p_story jsonb, p_format text default 'carousel', p_partner uuid default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_run uuid; v_fmt text := coalesce(p_format, 'carousel');
begin
  v_uid := public.studio_require(p_project, 3, 'develop a character');
  perform public.character_check(p_project, p_character);
  if v_fmt not in ('carousel', 'conversation', 'dialogue') then raise exception 'Bad format.' using errcode = '22023'; end if;
  if v_fmt in ('conversation', 'dialogue') then
    if p_partner is null or p_partner = p_character then raise exception 'Choose a second character for the conversation.' using errcode = '22023'; end if;
    perform public.character_check(p_project, p_partner);
  end if;
  if jsonb_typeof(p_story) <> 'object' or coalesce(p_story ->> 'key', '') = '' or coalesce(p_story ->> 'headline', '') = ''
     or jsonb_typeof(p_story -> 'sources') <> 'array' or jsonb_array_length(p_story -> 'sources') = 0 then
    raise exception 'Choose a story with at least one report.' using errcode = '22023';
  end if;
  if exists (select 1 from public.agent_runs where project_id = p_project and task_type = 'post' and status in ('queued', 'running')
             and created_at > now() - interval '3 minutes' and input_payload ->> 'character_id' = p_character::text) then
    raise exception 'That character is still writing a post.' using errcode = 'PT409';
  end if;
  if public.studio_ai_budget_usd(p_project) - public.studio_ai_spent_month_usd(p_project) < (case when v_fmt = 'dialogue' then 0.15 else 0.05 end) then
    raise exception 'The team has used this month''s AI budget. Ask your Executive Producer.' using errcode = 'PT402';
  end if;
  insert into public.agent_runs (project_id, domain, status, task_type, input_payload, model_provider, prompt_version, requested_by, started_at)
  values (p_project, 'writer', 'running', 'post', jsonb_build_object('character_id', p_character, 'story_key', p_story ->> 'key',
          'format', v_fmt, 'partner_id', case when v_fmt <> 'carousel' then p_partner end),
          'anthropic', case when v_fmt = 'dialogue' then 'post-duet-v1' else 'post-v2' end, v_uid, now())
  returning id into v_run;
  return v_run;
end $$;

-- Her edit of the caption (and the alt text that follows the slides) on a news carousel.
create or replace function public.post_set_caption(p_project uuid, p_post uuid, p_voice jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.studio_require(p_project, 3, 'develop a character');
  if jsonb_typeof(p_voice) <> 'object' or length(p_voice::text) > 60000 then raise exception 'Bad caption.' using errcode = '22023'; end if;
  update public.character_posts set voice = voice || jsonb_build_object('caption', left(p_voice ->> 'caption', 3000), 'alt_text', coalesce(p_voice -> 'alt_text', '[]'::jsonb)), updated_at = now()
   where id = p_post and project_id = p_project and format = 'dialogue';
  if not found then raise exception 'Post not found.' using errcode = 'PT404'; end if;
end $$;
revoke all on function public.post_set_caption(uuid, uuid, jsonb) from public, anon;
grant execute on function public.post_set_caption(uuid, uuid, jsonb) to authenticated, service_role;

revoke all on function public.post_request(uuid, uuid, jsonb, text, uuid) from public, anon;
grant execute on function public.post_request(uuid, uuid, jsonb, text, uuid) to authenticated, service_role;

commit;
