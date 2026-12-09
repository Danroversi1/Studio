-- STUDIO — the Ticker: posting an approved post to Instagram, one post at a time, only when a
-- person presses "Approve and post". A film names the Instagram account its Ticker posts to
-- (ticker_settings.instagram); the access token lives in the server's environment, never here.
-- A publish holds the four slide images for the few minutes Instagram needs to fetch them
-- (through an unguessable address), then drops them. A post can be on Instagram once.
begin;

alter table public.ticker_settings add column if not exists instagram jsonb
  check (instagram is null or (jsonb_typeof(instagram) = 'object' and instagram ->> 'account_id' ~ '^[0-9]{5,30}$'));

create table if not exists public.ticker_publishes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  post_id uuid not null references public.ticker_posts(id) on delete cascade,
  post_version integer not null,
  account_id text not null,
  caption text not null,
  -- uploading: the browser is sending the slide images. publishing: the server is talking to
  -- Instagram. unsure: the last step's answer never arrived, so the post may or may not be up.
  status text not null default 'uploading' check (status in ('uploading', 'publishing', 'posted', 'failed', 'unsure')),
  -- The secret part of the images' address. Never readable by people (column grants below).
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  media_id text,
  permalink text check (permalink is null or permalink ~ '^https://'),
  error text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  posted_at timestamptz
);
create index if not exists ticker_publishes_idx on public.ticker_publishes (project_id, created_at desc);
-- One live attempt or one finished post per ticker post: the guard against posting twice.
create unique index if not exists ticker_publishes_once on public.ticker_publishes (post_id) where status in ('uploading', 'publishing', 'posted');

create table if not exists public.ticker_publish_images (
  publish_id uuid not null references public.ticker_publishes(id) on delete cascade,
  idx smallint not null check (idx between 0 and 3),
  bytes bytea not null check (octet_length(bytes) between 1000 and 3000000),
  primary key (publish_id, idx)
);

alter table public.ticker_publishes enable row level security;
alter table public.ticker_publish_images enable row level security;
drop policy if exists ticker_publishes_read on public.ticker_publishes;
create policy ticker_publishes_read on public.ticker_publishes for select to authenticated using (public.studio_level(project_id) >= 2);
revoke all on public.ticker_publishes from anon, authenticated;
grant select (id, project_id, post_id, post_version, account_id, caption, status, media_id, permalink, error, created_by, created_at, updated_at, posted_at)
  on public.ticker_publishes to authenticated;
revoke all on public.ticker_publish_images from anon, authenticated;

/** Start posting an approved post. Refuses a second post of the same ticker post. */
create or replace function public.ticker_publish_begin(p_project uuid, p_post uuid, p_force boolean default false)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_account text; p public.ticker_posts; v_id uuid;
begin
  v_uid := public.studio_require(p_project, 3, 'post to Instagram');
  select instagram ->> 'account_id' into v_account from public.ticker_settings where project_id = p_project;
  if v_account is null then raise exception 'This film has no Instagram account linked.' using errcode = '22023'; end if;
  select * into p from public.ticker_posts where id = p_post and project_id = p_project for update;
  if p.id is null then raise exception 'Post not found.' using errcode = 'PT404'; end if;
  if p.status <> 'approved' then raise exception 'Approve the post before posting it.' using errcode = '22023'; end if;
  if public.post_blocked(p.checks) then raise exception 'Fix what the checks found before posting.' using errcode = '22023'; end if;
  if length(coalesce(p.notes ->> 'caption', '')) > 2200 then raise exception 'The caption is longer than Instagram allows (2,200 characters).' using errcode = '22023'; end if;
  -- An upload that never finished did nothing outside Studio. A publish that never reported
  -- back (ten minutes) may have reached Instagram: say so instead of guessing.
  update public.ticker_publishes set status = 'failed', error = 'The slide images never finished uploading.', updated_at = now()
   where post_id = p_post and status = 'uploading';
  update public.ticker_publishes set status = 'unsure', error = 'Studio never heard back from Instagram.', updated_at = now()
   where post_id = p_post and status = 'publishing' and updated_at < now() - interval '10 minutes';
  delete from public.ticker_publish_images i using public.ticker_publishes u where i.publish_id = u.id and u.post_id = p_post and u.status in ('failed', 'unsure');
  if exists (select 1 from public.ticker_publishes where post_id = p_post and status = 'posted') then
    raise exception 'This post is already on Instagram.' using errcode = 'PT409';
  end if;
  if exists (select 1 from public.ticker_publishes where post_id = p_post and status = 'publishing') then
    raise exception 'This post is being sent to Instagram right now.' using errcode = 'PT409';
  end if;
  if not coalesce(p_force, false) and exists (select 1 from public.ticker_publishes where post_id = p_post and status = 'unsure') then
    raise exception 'Instagram may already have this post. Check the account before posting it again.' using errcode = 'PT409';
  end if;
  insert into public.ticker_publishes (project_id, post_id, post_version, account_id, caption, created_by)
  values (p_project, p_post, p.version, v_account, coalesce(p.notes ->> 'caption', ''), v_uid) returning id into v_id;
  return v_id;
end $$;

/** One slide image (a JPEG, base64) for a publish that is still uploading. */
create or replace function public.ticker_publish_image(p_project uuid, p_publish uuid, p_idx integer, p_jpeg text)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; u public.ticker_publishes; v_bytes bytea;
begin
  v_uid := public.studio_require(p_project, 3, 'post to Instagram');
  select * into u from public.ticker_publishes where id = p_publish and project_id = p_project for update;
  if u.id is null or u.created_by <> v_uid then raise exception 'Post not found.' using errcode = 'PT404'; end if;
  if u.status <> 'uploading' then raise exception 'This post is no longer waiting for its images.' using errcode = 'PT409'; end if;
  if p_idx is null or p_idx not between 0 and 3 then raise exception 'A ticker post has four slides.' using errcode = '22023'; end if;
  begin
    v_bytes := decode(p_jpeg, 'base64');
  exception when others then
    raise exception 'That slide image couldn''t be read.' using errcode = '22023';
  end;
  if octet_length(v_bytes) not between 1000 and 3000000 or substring(v_bytes from 1 for 3) <> '\xffd8ff'::bytea then
    raise exception 'Slide images must be JPEGs under 3 MB.' using errcode = '22023';
  end if;
  insert into public.ticker_publish_images (publish_id, idx, bytes) values (p_publish, p_idx, v_bytes)
  on conflict (publish_id, idx) do update set bytes = excluded.bytes;
  update public.ticker_publishes set updated_at = now() where id = p_publish;
end $$;

/** All four images are in: hand the publish to the server. The post must not have changed. */
create or replace function public.ticker_publish_start(p_project uuid, p_publish uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; u public.ticker_publishes; p public.ticker_posts;
begin
  v_uid := public.studio_require(p_project, 3, 'post to Instagram');
  select * into u from public.ticker_publishes where id = p_publish and project_id = p_project for update;
  if u.id is null or u.created_by <> v_uid then raise exception 'Post not found.' using errcode = 'PT404'; end if;
  if u.status <> 'uploading' then raise exception 'This post was already sent.' using errcode = 'PT409'; end if;
  select * into p from public.ticker_posts where id = u.post_id for update;
  if p.status <> 'approved' or p.version <> u.post_version then
    -- The abandoned upload is cleared by the next ticker_publish_begin.
    raise exception 'The post changed before it was sent. Reload and try again.' using errcode = 'PT409';
  end if;
  if (select count(*) from public.ticker_publish_images where publish_id = p_publish) <> 4 then
    raise exception 'The four slide images didn''t all arrive. Try again.' using errcode = '22023';
  end if;
  update public.ticker_publishes set status = 'publishing', updated_at = now() where id = p_publish;
end $$;

/** SERVICE ROLE ONLY. Records how the publish ended and drops the images. */
create or replace function public.ticker_publish_finish(p_publish uuid, p_status text, p_media text, p_permalink text, p_error text)
returns void
language plpgsql security definer set search_path = '' as $$
declare u public.ticker_publishes;
begin
  if p_status not in ('posted', 'failed', 'unsure') then raise exception 'Bad status.' using errcode = '22023'; end if;
  select * into u from public.ticker_publishes where id = p_publish for update;
  if u.id is null or u.status <> 'publishing' then raise exception 'Publish not running.' using errcode = 'PT409'; end if;
  update public.ticker_publishes set status = p_status, media_id = left(p_media, 100),
         permalink = case when p_permalink ~ '^https://' then left(p_permalink, 400) end, error = left(p_error, 500),
         posted_at = case when p_status = 'posted' then now() end, updated_at = now()
   where id = p_publish;
  delete from public.ticker_publish_images where publish_id = p_publish;
end $$;

do $$ declare f text;
begin
  foreach f in array array['ticker_publish_begin(uuid, uuid, boolean)', 'ticker_publish_image(uuid, uuid, integer, text)', 'ticker_publish_start(uuid, uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  execute 'revoke all on function public.ticker_publish_finish(uuid, text, text, text, text) from public, anon, authenticated';
  execute 'grant execute on function public.ticker_publish_finish(uuid, text, text, text, text) to service_role';
end $$;

commit;
