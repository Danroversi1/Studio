-- STUDIO — Character posts (Instagram carousels): a character writes about one World story in
-- their own voice, as 5 slides. Slides 1–3 are strictly factual (headline, who reported it);
-- the character's slant appears only from slide 4 (consequences); slide 5 invites people to
-- subscribe. A draft is written by one model call; Studio's code checks it; she edits,
-- approves or rejects. Nothing here changes the story, the characters' knowledge or feelings,
-- and nothing is published: text to copy, posting stays manual.
begin;

create table if not exists public.character_posts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  character_id uuid not null references public.entities(id) on delete cascade,
  story_key text not null check (length(story_key) between 1 and 200),
  -- What the writer was given: headline, outlets, reports, standing. Kept as it was.
  story jsonb not null,
  slides jsonb not null check (jsonb_typeof(slides) = 'array' and jsonb_array_length(slides) between 1 and 8),
  checks jsonb not null default '[]'::jsonb check (jsonb_typeof(checks) = 'array'),
  -- How the character was doing when it was written (stress, mood), for the record.
  voice jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'approved', 'rejected')),
  version integer not null default 1,
  model text,
  agent_run_id uuid references public.agent_runs(id) on delete set null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_by uuid references auth.users(id),
  decided_at timestamptz
);
create index if not exists character_posts_idx on public.character_posts (project_id, created_at desc);

do $$ declare t text;
begin
  foreach t in array array['character_posts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.studio_level(project_id) >= 2)', t || '_read', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete, truncate, references, trigger on public.%I from authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

-- A failing check marked "block" keeps a draft from being approved.
create or replace function public.post_blocked(p_checks jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select exists (select 1 from jsonb_array_elements(coalesce(p_checks, '[]'::jsonb)) c
                  where coalesce((c ->> 'ok')::boolean, true) = false and coalesce((c ->> 'block')::boolean, false))
$$;

-- She asks a character to write about a story. Budget-gated like every model call.
create or replace function public.post_request(p_project uuid, p_character uuid, p_story jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_run uuid;
begin
  v_uid := public.studio_require(p_project, 3, 'develop a character');
  perform public.character_check(p_project, p_character);
  if jsonb_typeof(p_story) <> 'object' or coalesce(p_story ->> 'key', '') = '' or coalesce(p_story ->> 'headline', '') = ''
     or jsonb_typeof(p_story -> 'sources') <> 'array' or jsonb_array_length(p_story -> 'sources') = 0 then
    raise exception 'Choose a story with at least one report.' using errcode = '22023';
  end if;
  if exists (select 1 from public.agent_runs where project_id = p_project and task_type = 'post' and status in ('queued', 'running')
             and created_at > now() - interval '2 minutes' and input_payload ->> 'character_id' = p_character::text) then
    raise exception 'That character is still writing a post.' using errcode = 'PT409';
  end if;
  if public.studio_ai_budget_usd(p_project) - public.studio_ai_spent_month_usd(p_project) < 0.05 then
    raise exception 'The team has used this month''s AI budget. Ask your Executive Producer.' using errcode = 'PT402';
  end if;
  insert into public.agent_runs (project_id, domain, status, task_type, input_payload, model_provider, prompt_version, requested_by, started_at)
  values (p_project, 'writer', 'running', 'post', jsonb_build_object('character_id', p_character, 'story_key', p_story ->> 'key'),
          'anthropic', 'post-v1', v_uid, now())
  returning id into v_run;
  return v_run;
end $$;

/** SERVICE ROLE ONLY. Saves the checked draft and records the cost in one step. */
create or replace function public.post_complete(p_run uuid, p_story jsonb, p_slides jsonb, p_checks jsonb, p_voice jsonb,
  p_usage jsonb, p_cost_usd numeric, p_model text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.agent_runs; v_id uuid;
begin
  select * into r from public.agent_runs where id = p_run for update;
  if r.id is null or r.task_type <> 'post' or r.status <> 'running' then raise exception 'Run not running.' using errcode = 'PT409'; end if;
  insert into public.character_posts (project_id, character_id, story_key, story, slides, checks, voice, model, agent_run_id, created_by)
  values (r.project_id, (r.input_payload ->> 'character_id')::uuid, r.input_payload ->> 'story_key', p_story, p_slides,
          coalesce(p_checks, '[]'::jsonb), coalesce(p_voice, '{}'::jsonb), left(p_model, 100), r.id, r.requested_by)
  returning id into v_id;
  perform public.studio_record_ai_charge(r, p_usage, p_cost_usd);
  update public.agent_runs set status = 'succeeded', completed_at = now(), model_name = left(p_model, 100), token_usage = coalesce(p_usage, '{}'::jsonb),
         output_payload = jsonb_build_object('post_id', v_id) where id = r.id;
  return v_id;
end $$;

-- Her edits (the checks are worked out again by Studio's code before saving).
create or replace function public.post_edit(p_project uuid, p_post uuid, p_slides jsonb, p_checks jsonb, p_version integer)
returns integer
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; p public.character_posts;
begin
  v_uid := public.studio_require(p_project, 3, 'develop a character');
  select * into p from public.character_posts where id = p_post and project_id = p_project for update;
  if p.id is null then raise exception 'Post not found.' using errcode = 'PT404'; end if;
  if p.version <> p_version then raise exception 'Someone changed this post. Reload to see the latest.' using errcode = 'PT409'; end if;
  if jsonb_typeof(p_slides) <> 'array' or jsonb_array_length(p_slides) not between 1 and 8 then raise exception 'Bad slides.' using errcode = '22023'; end if;
  update public.character_posts set slides = p_slides, checks = coalesce(p_checks, '[]'::jsonb), version = version + 1,
         status = case when status = 'approved' then 'draft' else status end, updated_at = now()
   where id = p_post;
  return p.version + 1;
end $$;

create or replace function public.post_decide(p_project uuid, p_post uuid, p_status text)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; p public.character_posts;
begin
  v_uid := public.studio_require(p_project, 3, 'develop a character');
  if p_status not in ('draft', 'approved', 'rejected') then raise exception 'Bad status.' using errcode = '22023'; end if;
  select * into p from public.character_posts where id = p_post and project_id = p_project for update;
  if p.id is null then raise exception 'Post not found.' using errcode = 'PT404'; end if;
  if p_status = 'approved' and public.post_blocked(p.checks) then
    raise exception 'Fix what the checks found before approving.' using errcode = '22023';
  end if;
  update public.character_posts set status = p_status, decided_by = v_uid, decided_at = now(), updated_at = now() where id = p_post;
end $$;

do $$ declare f text;
begin
  foreach f in array array['post_request(uuid, uuid, jsonb)', 'post_edit(uuid, uuid, jsonb, jsonb, integer)', 'post_decide(uuid, uuid, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  foreach f in array array['post_complete(uuid, jsonb, jsonb, jsonb, jsonb, jsonb, numeric, text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

commit;
