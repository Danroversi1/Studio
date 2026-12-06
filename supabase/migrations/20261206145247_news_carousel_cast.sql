-- STUDIO — news carousels with two to four characters: up to two more beyond the pair.
begin;

alter table public.character_posts add column if not exists extra_ids uuid[] not null default '{}';
alter table public.character_posts drop constraint if exists character_posts_extra_check;
alter table public.character_posts add constraint character_posts_extra_check check (cardinality(extra_ids) <= 2);

drop function if exists public.post_request(uuid, uuid, jsonb, text, uuid);
create or replace function public.post_request(p_project uuid, p_character uuid, p_story jsonb, p_format text default 'carousel', p_partner uuid default null, p_extra uuid[] default '{}')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_run uuid; v_fmt text := coalesce(p_format, 'carousel'); v_extra uuid[] := coalesce(p_extra, '{}'); x uuid;
begin
  v_uid := public.studio_require(p_project, 3, 'develop a character');
  perform public.character_check(p_project, p_character);
  if v_fmt not in ('carousel', 'conversation', 'dialogue') then raise exception 'Bad format.' using errcode = '22023'; end if;
  if v_fmt in ('conversation', 'dialogue') then
    if p_partner is null or p_partner = p_character then raise exception 'Choose a second character for the conversation.' using errcode = '22023'; end if;
    perform public.character_check(p_project, p_partner);
  end if;
  if cardinality(v_extra) > 0 then
    if v_fmt <> 'dialogue' then raise exception 'Only news carousels take more than two characters.' using errcode = '22023'; end if;
    if cardinality(v_extra) > 2 then raise exception 'A news carousel has four characters at most.' using errcode = '22023'; end if;
    if (select count(distinct e) from unnest(v_extra || array[p_character, p_partner]) e) <> cardinality(v_extra) + 2 then
      raise exception 'Choose different characters.' using errcode = '22023';
    end if;
    foreach x in array v_extra loop perform public.character_check(p_project, x); end loop;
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
          'format', v_fmt, 'partner_id', case when v_fmt <> 'carousel' then p_partner end, 'extra_ids', to_jsonb(v_extra)),
          'anthropic', case when v_fmt = 'dialogue' then 'post-duet-v2' else 'post-v2' end, v_uid, now())
  returning id into v_run;
  return v_run;
end $$;

create or replace function public.post_complete(p_run uuid, p_story jsonb, p_slides jsonb, p_checks jsonb, p_voice jsonb,
  p_usage jsonb, p_cost_usd numeric, p_model text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.agent_runs; v_id uuid;
begin
  select * into r from public.agent_runs where id = p_run for update;
  if r.id is null or r.task_type <> 'post' or r.status <> 'running' then raise exception 'Run not running.' using errcode = 'PT409'; end if;
  insert into public.character_posts (project_id, character_id, story_key, story, slides, checks, voice, model, agent_run_id, created_by, format, partner_id, extra_ids)
  values (r.project_id, (r.input_payload ->> 'character_id')::uuid, r.input_payload ->> 'story_key', p_story, p_slides,
          coalesce(p_checks, '[]'::jsonb), coalesce(p_voice, '{}'::jsonb), left(p_model, 100), r.id, r.requested_by,
          coalesce(r.input_payload ->> 'format', 'carousel'), nullif(r.input_payload ->> 'partner_id', '')::uuid,
          coalesce((select array_agg(e::uuid) from jsonb_array_elements_text(coalesce(r.input_payload -> 'extra_ids', '[]'::jsonb)) e), '{}'))
  returning id into v_id;
  perform public.studio_record_ai_charge(r, p_usage, p_cost_usd);
  update public.agent_runs set status = 'succeeded', completed_at = now(), model_name = left(p_model, 100), token_usage = coalesce(p_usage, '{}'::jsonb),
         output_payload = jsonb_build_object('post_id', v_id) where id = r.id;
  return v_id;
end $$;

revoke all on function public.post_request(uuid, uuid, jsonb, text, uuid, uuid[]) from public, anon;
grant execute on function public.post_request(uuid, uuid, jsonb, text, uuid, uuid[]) to authenticated, service_role;
revoke all on function public.post_complete(uuid, jsonb, jsonb, jsonb, jsonb, jsonb, numeric, text) from public, anon, authenticated;
grant execute on function public.post_complete(uuid, jsonb, jsonb, jsonb, jsonb, jsonb, numeric, text) to service_role;

commit;
