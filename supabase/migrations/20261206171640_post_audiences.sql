-- STUDIO — audiences for posts: who a post is for. Claude edits each news carousel for the
-- selected audience. A profile is the team's guidance about readers, not a source of facts.
begin;

create table if not exists public.post_audiences (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null check (length(name) between 2 and 80),
  profile text not null check (length(profile) between 20 and 6000),
  version integer not null default 1,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create index if not exists post_audiences_idx on public.post_audiences (project_id, created_at);

alter table public.post_audiences enable row level security;
drop policy if exists post_audiences_read on public.post_audiences;
create policy post_audiences_read on public.post_audiences for select to authenticated using (public.studio_level(project_id) >= 2);
revoke all on public.post_audiences from anon;
revoke insert, update, delete, truncate, references, trigger on public.post_audiences from authenticated;
grant select on public.post_audiences to authenticated;

-- Create (p_id null) or update an audience.
create or replace function public.audience_save(p_project uuid, p_id uuid, p_name text, p_profile text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_id uuid;
begin
  v_uid := public.studio_require(p_project, 3, 'edit audiences');
  if length(trim(coalesce(p_name, ''))) < 2 or length(trim(coalesce(p_profile, ''))) < 20 then
    raise exception 'An audience needs a name and a profile of at least a sentence.' using errcode = '22023';
  end if;
  if p_id is null then
    if (select count(*) from public.post_audiences where project_id = p_project and archived_at is null) >= 20 then
      raise exception 'A film can have 20 audiences at most.' using errcode = '22023';
    end if;
    insert into public.post_audiences (project_id, name, profile, created_by, updated_by)
    values (p_project, left(trim(p_name), 80), left(trim(p_profile), 6000), v_uid, v_uid) returning id into v_id;
  else
    update public.post_audiences set name = left(trim(p_name), 80), profile = left(trim(p_profile), 6000), version = version + 1, updated_by = v_uid, updated_at = now()
     where id = p_id and project_id = p_project and archived_at is null returning id into v_id;
    if v_id is null then raise exception 'Audience not found.' using errcode = 'PT404'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.audience_archive(p_project uuid, p_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.studio_require(p_project, 3, 'edit audiences');
  update public.post_audiences set archived_at = now(), updated_at = now() where id = p_id and project_id = p_project and archived_at is null;
  if not found then raise exception 'Audience not found.' using errcode = 'PT404'; end if;
end $$;

revoke all on function public.audience_save(uuid, uuid, text, text) from public, anon;
grant execute on function public.audience_save(uuid, uuid, text, text) to authenticated, service_role;
revoke all on function public.audience_archive(uuid, uuid) from public, anon;
grant execute on function public.audience_archive(uuid, uuid) to authenticated, service_role;

commit;
