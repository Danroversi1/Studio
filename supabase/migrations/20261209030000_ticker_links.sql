begin;
-- STUDIO — the Ticker draws on the film like a character does: the director's treatment
-- (read in her browser with her own Google permission, kept as text for the writer) and
-- Knowledge Base collections linked with a purpose. These shape the one written line's point
-- of view and words. They are never a source of figures: numbers come from readings only.

alter table public.ticker_settings add column if not exists treatment_ref uuid references public.research_references(id) on delete set null;
alter table public.ticker_settings add column if not exists treatment_title text check (treatment_title is null or length(treatment_title) <= 300);
alter table public.ticker_settings add column if not exists treatment_text text check (treatment_text is null or length(treatment_text) <= 60000);
alter table public.ticker_settings add column if not exists treatment_read_at timestamptz;

create table if not exists public.ticker_knowledge (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  collection_id uuid not null references public.knowledge_collections(id) on delete cascade,
  -- voice: how it sounds (writing to echo). viewpoint: what it believes and cares about.
  -- background: what it knows about the field.
  purpose text not null check (purpose in ('voice', 'viewpoint', 'background')),
  note text check (note is null or length(note) <= 1000),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index if not exists ticker_knowledge_pair_idx on public.ticker_knowledge (project_id, collection_id) where archived_at is null;

alter table public.ticker_knowledge enable row level security;
drop policy if exists ticker_knowledge_read on public.ticker_knowledge;
create policy ticker_knowledge_read on public.ticker_knowledge for select to authenticated using (public.studio_level(project_id) >= 2);
revoke all on public.ticker_knowledge from anon;
revoke insert, update, delete, truncate, references, trigger on public.ticker_knowledge from authenticated;
grant select on public.ticker_knowledge to authenticated;

/** Link a collection to the ticker (or change its purpose and note). */
create or replace function public.ticker_knowledge_save(p_project uuid, p_collection uuid, p_purpose text, p_note text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_id uuid;
begin
  v_uid := public.studio_require(p_project, 3, 'edit the ticker');
  if p_purpose not in ('voice', 'viewpoint', 'background') then raise exception 'Choose what the ticker uses this for.' using errcode = '22023'; end if;
  if not exists (select 1 from public.knowledge_collections where id = p_collection and project_id = p_project and archived_at is null) then
    raise exception 'Collection not found.' using errcode = 'PT404';
  end if;
  update public.ticker_knowledge set purpose = p_purpose, note = nullif(left(trim(coalesce(p_note, '')), 1000), ''), updated_at = now()
   where project_id = p_project and collection_id = p_collection and archived_at is null returning id into v_id;
  if v_id is null then
    if (select count(*) from public.ticker_knowledge where project_id = p_project and archived_at is null) >= 8 then
      raise exception 'The ticker can draw on 8 collections at most.' using errcode = '22023';
    end if;
    insert into public.ticker_knowledge (project_id, collection_id, purpose, note, created_by)
    values (p_project, p_collection, p_purpose, nullif(left(trim(coalesce(p_note, '')), 1000), ''), v_uid) returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.ticker_knowledge_remove(p_project uuid, p_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.studio_require(p_project, 3, 'edit the ticker');
  update public.ticker_knowledge set archived_at = now(), updated_at = now() where id = p_id and project_id = p_project and archived_at is null;
  if not found then raise exception 'That link isn''t there anymore.' using errcode = 'PT404'; end if;
end $$;

/** Keep the treatment's text for the ticker's writer (p_text null unlinks it). The reference must be on this film. */
create or replace function public.ticker_treatment_save(p_project uuid, p_ref uuid, p_title text, p_text text)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid;
begin
  v_uid := public.studio_require(p_project, 3, 'edit the ticker');
  if p_text is not null then
    if length(trim(p_text)) < 40 then raise exception 'The treatment has almost no text to read.' using errcode = '22023'; end if;
    if p_ref is null or not exists (select 1 from public.research_references where id = p_ref and project_id = p_project) then
      raise exception 'Treatment not found.' using errcode = 'PT404';
    end if;
  end if;
  insert into public.ticker_settings (project_id, updated_by, treatment_ref, treatment_title, treatment_text, treatment_read_at)
  values (p_project, v_uid, case when p_text is null then null else p_ref end, case when p_text is null then null else left(coalesce(p_title, 'Treatment'), 300) end,
          left(p_text, 60000), case when p_text is null then null else now() end)
  on conflict (project_id) do update set treatment_ref = excluded.treatment_ref, treatment_title = excluded.treatment_title,
    treatment_text = excluded.treatment_text, treatment_read_at = excluded.treatment_read_at, updated_by = v_uid, updated_at = now();
end $$;

do $$ declare f text;
begin
  foreach f in array array['ticker_knowledge_save(uuid, uuid, text, text)', 'ticker_knowledge_remove(uuid, uuid)', 'ticker_treatment_save(uuid, uuid, text, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;

commit;
