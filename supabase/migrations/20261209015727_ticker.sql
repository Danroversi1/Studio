-- STUDIO — the Ticker desk: faceless data posts. A film keeps a board of numbers (prediction
-- market odds, AI and tech signals). Studio reads them once a day with no model, and a post is
-- one reading: the number and its context are built by code; one line of meaning is written by
-- the model, checked by code, and approved by a person. Nothing is published.
begin;

-- The feed's concept: what it is called, what it promises, how it sounds.
create table if not exists public.ticker_settings (
  project_id uuid primary key references public.projects(id) on delete cascade,
  name text not null default '' check (length(name) <= 80),
  promise text not null default '' check (length(promise) <= 400),
  voice text not null default '' check (length(voice) <= 3000),
  follow text not null default '' check (length(follow) <= 180),
  version integer not null default 1,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

-- The board: which numbers this film watches.
create table if not exists public.ticker_series (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  kind text not null check (kind in ('market', 'signal')),
  adapter text not null check (adapter in ('polymarket', 'pypi', 'npm', 'hn')),
  ref text not null check (length(ref) between 1 and 200),
  label text not null check (length(label) between 2 and 240),
  unit text not null check (unit in ('%', 'count')),
  source_name text not null check (length(source_name) between 2 and 80),
  source_url text check (source_url is null or source_url ~ '^https://'),
  meta jsonb not null default '{}'::jsonb,
  paused boolean not null default false,
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index if not exists ticker_series_unique on public.ticker_series (project_id, adapter, ref) where archived_at is null;

-- One value per series per day (UTC). Written by the server's daily read only.
create table if not exists public.ticker_points (
  series_id uuid not null references public.ticker_series(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  day date not null,
  value numeric not null,
  fetched_at timestamptz not null default now(),
  primary key (series_id, day)
);
create index if not exists ticker_points_project_idx on public.ticker_points (project_id, day desc);

create table if not exists public.ticker_posts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  series_id uuid not null references public.ticker_series(id) on delete cascade,
  day date not null,
  reading jsonb not null,
  slides jsonb not null check (jsonb_typeof(slides) = 'array' and jsonb_array_length(slides) between 1 and 6),
  checks jsonb not null default '[]'::jsonb check (jsonb_typeof(checks) = 'array'),
  notes jsonb not null default '{}'::jsonb,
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
create index if not exists ticker_posts_idx on public.ticker_posts (project_id, created_at desc);

do $$ declare t text;
begin
  foreach t in array array['ticker_settings', 'ticker_series', 'ticker_points', 'ticker_posts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.studio_level(project_id) >= 2)', t || '_read', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete, truncate, references, trigger on public.%I from authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

create or replace function public.ticker_settings_save(p_project uuid, p_name text, p_promise text, p_voice text, p_follow text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v integer;
begin
  v_uid := public.studio_require(p_project, 3, 'edit the ticker');
  insert into public.ticker_settings (project_id, name, promise, voice, follow, updated_by)
  values (p_project, left(trim(coalesce(p_name, '')), 80), left(trim(coalesce(p_promise, '')), 400), left(trim(coalesce(p_voice, '')), 3000), left(trim(coalesce(p_follow, '')), 180), v_uid)
  on conflict (project_id) do update set name = excluded.name, promise = excluded.promise, voice = excluded.voice, follow = excluded.follow,
    version = public.ticker_settings.version + 1, updated_by = v_uid, updated_at = now()
  returning version into v;
  return v;
end $$;

create or replace function public.ticker_series_add(p_project uuid, p_kind text, p_adapter text, p_ref text, p_label text, p_unit text,
  p_source_name text, p_source_url text, p_meta jsonb default '{}'::jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_id uuid;
begin
  v_uid := public.studio_require(p_project, 3, 'edit the ticker');
  if p_kind not in ('market', 'signal') or p_adapter not in ('polymarket', 'pypi', 'npm', 'hn') or p_unit not in ('%', 'count')
     or (p_kind = 'market') <> (p_adapter = 'polymarket') or length(trim(coalesce(p_ref, ''))) = 0 or length(trim(coalesce(p_label, ''))) < 2 then
    raise exception 'That number can''t be added.' using errcode = '22023';
  end if;
  if exists (select 1 from public.ticker_series where project_id = p_project and adapter = p_adapter and ref = trim(p_ref) and archived_at is null) then
    raise exception 'That number is already on the board.' using errcode = 'PT409';
  end if;
  if (select count(*) from public.ticker_series where project_id = p_project and archived_at is null) >= 40 then
    raise exception 'A board holds 40 numbers at most. Remove one first.' using errcode = '22023';
  end if;
  insert into public.ticker_series (project_id, kind, adapter, ref, label, unit, source_name, source_url, meta, created_by)
  values (p_project, p_kind, p_adapter, left(trim(p_ref), 200), left(trim(p_label), 240), p_unit, left(trim(p_source_name), 80),
          nullif(left(trim(coalesce(p_source_url, '')), 500), ''), coalesce(p_meta, '{}'::jsonb), v_uid)
  returning id into v_id;
  return v_id;
end $$;

-- Pause, resume or remove (archive) a number. Its past readings and posts are kept.
create or replace function public.ticker_series_set(p_project uuid, p_id uuid, p_action text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.studio_require(p_project, 3, 'edit the ticker');
  if p_action not in ('pause', 'resume', 'remove') then raise exception 'Bad action.' using errcode = '22023'; end if;
  update public.ticker_series set paused = case p_action when 'pause' then true when 'resume' then false else paused end,
         archived_at = case when p_action = 'remove' then now() else archived_at end
   where id = p_id and project_id = p_project and archived_at is null;
  if not found then raise exception 'That number isn''t on the board.' using errcode = 'PT404'; end if;
end $$;

-- A person asks for today's read (at most once a minute per film). The server then reads.
create or replace function public.ticker_refresh_check(p_project uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.studio_require(p_project, 3, 'refresh the ticker');
  if exists (select 1 from public.ticker_series where project_id = p_project and last_attempt_at > now() - interval '1 minute') then
    raise exception 'The board was read a moment ago. Try again in a minute.' using errcode = 'PT409';
  end if;
end $$;

create or replace function public.ticker_request(p_project uuid, p_series uuid, p_day date)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_run uuid;
begin
  v_uid := public.studio_require(p_project, 3, 'write a ticker post');
  if not exists (select 1 from public.ticker_series where id = p_series and project_id = p_project and archived_at is null) then
    raise exception 'That number isn''t on the board.' using errcode = 'PT404';
  end if;
  if not exists (select 1 from public.ticker_points where series_id = p_series and day = p_day) then
    raise exception 'There is no reading for that day yet. Refresh the board first.' using errcode = '22023';
  end if;
  if exists (select 1 from public.agent_runs where project_id = p_project and task_type = 'ticker' and status in ('queued', 'running')
             and created_at > now() - interval '2 minutes' and input_payload ->> 'series_id' = p_series::text) then
    raise exception 'A post about that number is still being written.' using errcode = 'PT409';
  end if;
  if public.studio_ai_budget_usd(p_project) - public.studio_ai_spent_month_usd(p_project) < 0.05 then
    raise exception 'The team has used this month''s AI budget. Ask your Executive Producer.' using errcode = 'PT402';
  end if;
  insert into public.agent_runs (project_id, domain, status, task_type, input_payload, model_provider, prompt_version, requested_by, started_at)
  values (p_project, 'writer', 'running', 'ticker', jsonb_build_object('series_id', p_series, 'day', p_day), 'anthropic', 'ticker-v1', v_uid, now())
  returning id into v_run;
  return v_run;
end $$;

/** SERVICE ROLE ONLY. Saves the checked draft and records the cost in one step. */
create or replace function public.ticker_complete(p_run uuid, p_reading jsonb, p_slides jsonb, p_checks jsonb, p_notes jsonb,
  p_usage jsonb, p_cost_usd numeric, p_model text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.agent_runs; v_id uuid;
begin
  select * into r from public.agent_runs where id = p_run for update;
  if r.id is null or r.task_type <> 'ticker' or r.status <> 'running' then raise exception 'Run not running.' using errcode = 'PT409'; end if;
  insert into public.ticker_posts (project_id, series_id, day, reading, slides, checks, notes, model, agent_run_id, created_by)
  values (r.project_id, (r.input_payload ->> 'series_id')::uuid, (r.input_payload ->> 'day')::date, p_reading, p_slides,
          coalesce(p_checks, '[]'::jsonb), coalesce(p_notes, '{}'::jsonb), left(p_model, 100), r.id, r.requested_by)
  returning id into v_id;
  perform public.studio_record_ai_charge(r, p_usage, p_cost_usd);
  update public.agent_runs set status = 'succeeded', completed_at = now(), model_name = left(p_model, 100), token_usage = coalesce(p_usage, '{}'::jsonb),
         output_payload = jsonb_build_object('ticker_post_id', v_id) where id = r.id;
  return v_id;
end $$;

create or replace function public.ticker_edit(p_project uuid, p_post uuid, p_slides jsonb, p_checks jsonb, p_caption text, p_version integer)
returns integer
language plpgsql security definer set search_path = '' as $$
declare p public.ticker_posts;
begin
  perform public.studio_require(p_project, 3, 'edit a ticker post');
  select * into p from public.ticker_posts where id = p_post and project_id = p_project for update;
  if p.id is null then raise exception 'Post not found.' using errcode = 'PT404'; end if;
  if p.version <> p_version then raise exception 'Someone changed this post. Reload to see the latest.' using errcode = 'PT409'; end if;
  if jsonb_typeof(p_slides) <> 'array' or jsonb_array_length(p_slides) not between 1 and 6 then raise exception 'Bad slides.' using errcode = '22023'; end if;
  update public.ticker_posts set slides = p_slides, checks = coalesce(p_checks, '[]'::jsonb),
         notes = notes || jsonb_build_object('caption', left(coalesce(p_caption, ''), 2200)), version = version + 1,
         status = case when status = 'approved' then 'draft' else status end, updated_at = now()
   where id = p_post;
  return p.version + 1;
end $$;

create or replace function public.ticker_decide(p_project uuid, p_post uuid, p_status text)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; p public.ticker_posts;
begin
  v_uid := public.studio_require(p_project, 3, 'approve a ticker post');
  if p_status not in ('draft', 'approved', 'rejected') then raise exception 'Bad status.' using errcode = '22023'; end if;
  select * into p from public.ticker_posts where id = p_post and project_id = p_project for update;
  if p.id is null then raise exception 'Post not found.' using errcode = 'PT404'; end if;
  if p_status = 'approved' and public.post_blocked(p.checks) then
    raise exception 'Fix what the checks found before approving.' using errcode = '22023';
  end if;
  update public.ticker_posts set status = p_status, decided_by = v_uid, decided_at = now(), updated_at = now() where id = p_post;
end $$;

do $$ declare f text;
begin
  foreach f in array array['ticker_settings_save(uuid, text, text, text, text)', 'ticker_series_add(uuid, text, text, text, text, text, text, text, jsonb)',
      'ticker_series_set(uuid, uuid, text)', 'ticker_refresh_check(uuid)', 'ticker_request(uuid, uuid, date)',
      'ticker_edit(uuid, uuid, jsonb, jsonb, text, integer)', 'ticker_decide(uuid, uuid, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  foreach f in array array['ticker_complete(uuid, jsonb, jsonb, jsonb, jsonb, jsonb, numeric, text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

commit;
