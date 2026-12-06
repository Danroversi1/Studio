-- "How {name} is doing" without a computer: the film can choose Cloudflare's free Workers AI
-- as its mood judge instead of one of her paired computers. Same jobs, same judgments, same
-- scoring by Studio's code; only where the in tune / at odds / unrelated calls are made changes.
-- One judge per film: choosing the cloud clears the chosen computer, and choosing a computer
-- turns the cloud off.
begin;

alter table public.bubble_settings add column if not exists judge_cloud boolean not null default false;

-- Her setting (the same permission as choosing a computer).
create or replace function public.mood_set_judge_cloud(p_project uuid, p_on boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid;
begin
  v_uid := public.studio_require(p_project, 3, 'change the daily refresh');
  insert into public.bubble_settings (project_id, judge_cloud, judge_device, updated_by) values (p_project, coalesce(p_on, false), null, v_uid)
  on conflict (project_id) do update
     set judge_cloud = coalesce(p_on, false),
         judge_device = case when coalesce(p_on, false) then null else public.bubble_settings.judge_device end,
         version = public.bubble_settings.version + 1, updated_by = v_uid, updated_at = now();
end $$;

-- Choosing a computer now also turns the cloud judge off.
create or replace function public.mood_set_judge(p_project uuid, p_device uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid;
begin
  v_uid := public.studio_require(p_project, 3, 'change the daily refresh');
  if p_device is not null and not exists (select 1 from public.renderer_devices where id = p_device and user_id = v_uid and revoked_at is null) then
    raise exception 'Choose one of your connected computers.' using errcode = '22023';
  end if;
  insert into public.bubble_settings (project_id, judge_device, judge_cloud, updated_by) values (p_project, p_device, false, v_uid)
  on conflict (project_id) do update
     set judge_device = p_device,
         judge_cloud = case when p_device is not null then false else public.bubble_settings.judge_cloud end,
         version = public.bubble_settings.version + 1, updated_by = v_uid, updated_at = now();
end $$;

-- The server's cloud judge takes the next day of ONE film that chose the cloud: oldest day
-- first, one at a time per character, exactly like a computer's claim (device_id stays null).
create or replace function public.mood_claim_cloud(p_project uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  update public.mood_days set status = 'failed', error = 'Couldn''t be judged after 3 tries.', claimed_at = null, updated_at = now()
   where project_id = p_project and status = 'waiting' and attempts >= 3;
  select m.id into v_id from public.mood_days m
    join public.bubble_settings s on s.project_id = m.project_id
    join public.projects p on p.id = m.project_id
   where m.project_id = p_project and s.judge_cloud and p.status <> 'deleted'
     and m.status = 'waiting' and m.needs_judging
     and (m.claimed_at is null or m.claimed_at < now() - interval '15 minutes')
     and not exists (select 1 from public.mood_days e where e.character_id = m.character_id and e.day < m.day and e.status in ('waiting', 'judged'))
   order by m.day, m.created_at
   limit 1 for update of m skip locked;
  if v_id is null then return null; end if;
  update public.mood_days set claimed_at = now(), device_id = null, attempts = attempts + 1, updated_at = now() where id = v_id;
  return v_id;
end $$;

create or replace function public.mood_complete_cloud(p_id uuid, p_judgments jsonb, p_model text)
returns void
language plpgsql security definer set search_path = '' as $$
declare m public.mood_days;
begin
  select * into m from public.mood_days where id = p_id for update;
  if m.id is null or m.device_id is not null or m.claimed_at is null or m.status <> 'waiting' then
    raise exception 'Not a cloud job.' using errcode = 'PT404';
  end if;
  if jsonb_typeof(p_judgments) <> 'array' then raise exception 'Bad judgments.' using errcode = '22023'; end if;
  update public.mood_days set status = 'judged', judgments = p_judgments, model = left(p_model, 120), claimed_at = null, error = null, updated_at = now() where id = p_id;
end $$;

create or replace function public.mood_fail_cloud(p_id uuid, p_error text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.mood_days set claimed_at = null, error = left(p_error, 500), updated_at = now()
   where id = p_id and device_id is null and status = 'waiting';
end $$;

-- A computer's claim skips films that chose the cloud (judge_device is cleared then anyway).

do $$ declare f text;
begin
  execute 'revoke all on function public.mood_set_judge_cloud(uuid, boolean) from public, anon';
  execute 'grant execute on function public.mood_set_judge_cloud(uuid, boolean) to authenticated, service_role';
  execute 'revoke all on function public.mood_set_judge(uuid, uuid) from public, anon';
  execute 'grant execute on function public.mood_set_judge(uuid, uuid) to authenticated, service_role';
  foreach f in array array['mood_claim_cloud(uuid)', 'mood_complete_cloud(uuid, jsonb, text)', 'mood_fail_cloud(uuid, text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

commit;
