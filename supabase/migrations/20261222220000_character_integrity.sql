-- Character development is separate from score rules, rehearsal memory and canon.
begin;

-- Match lib/characters/integrity.ts. Only reject a coordinated shift. No rewriting
-- of prose or invalidation of historical versions. The trigger covers both RPCs.
create function public.character_fields_shifted(f jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(
    (f->>'writing') ~* '(?n)^[[:space:]]*(as stress|under stress|rising stress|at high stress|when stressed|when troubled)\M'
    and (f->>'samples') ~* '(?n)^[[:space:]]*(if writing|when writing|in public writing|for an audience|in a public post|write for|write with)\M'
    and (f->>'pressure') ~ '(?n)^[[:space:]]*["“][^\r\n]+["”][[:space:]]*$', false)
$$;
revoke all on function public.character_fields_shifted(jsonb) from public,anon,authenticated;

create function public.check_character_mapping()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.character_fields_shifted(new.confirmed) then
    raise exception 'Fields look shifted. Check Writing, Lines in their own words and Under pressure before saving.' using errcode='22023';
  end if;
  return new;
end $$;
revoke all on function public.check_character_mapping() from public,anon,authenticated;
create trigger check_character_mapping before insert or update of confirmed
  on public.character_profiles for each row execute function public.check_character_mapping();

create function public.character_rules_valid(r jsonb,k jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  keys constant text[] := array['knows','suspects','misbeliefs','conceals','unknown'];
begin
  if jsonb_typeof(r) is distinct from 'array' or jsonb_typeof(k) is distinct from 'object' then return false; end if;
  return jsonb_array_length(r) between 5 and 7 and not exists (
    select from jsonb_array_elements(r) e where jsonb_typeof(e) <> 'string'
      or length(e #>> '{}') > 320 or e #>> '{}' !~ '[^[:space:]]' or e #>> '{}' ~ '[\r\n]'
  ) and k ?& keys and k - keys = '{}'::jsonb and not exists (
    select from jsonb_each(k) e where jsonb_typeof(e.value) <> 'string'
      or length(e.value #>> '{}') > 1000 or (e.key in ('knows','unknown') and e.value #>> '{}' !~ '[^[:space:]]')
  );
end $$;
revoke all on function public.character_rules_valid(jsonb,jsonb) from public,anon,authenticated;

-- Drafts and approvals are immutable revisions. A later draft never overwrites
-- the approved record. Imported starting drafts carry no director attribution.
create table public.character_rule_versions (
  project_id uuid not null,
  character_id uuid not null,
  revision integer not null check (revision > 0),
  profile_version integer not null,
  day integer not null check (day > 0),
  status text not null check (status in ('draft','approved')),
  rules jsonb not null,
  knowledge jsonb not null,
  saved_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  primary key (character_id,revision),
  foreign key (project_id,character_id) references public.entities(project_id,id) on delete cascade,
  foreign key (character_id,profile_version) references public.character_profile_versions(entity_id,version) on delete cascade,
  check (saved_by is not null or (status = 'draft' and revision = 1)),
  check (public.character_rules_valid(rules,knowledge))
);
create index character_rules_by_project on public.character_rule_versions(project_id,character_id,revision desc);
alter table public.character_rule_versions enable row level security;
revoke all on public.character_rule_versions from public,anon,authenticated;
grant select on public.character_rule_versions to authenticated;
create policy character_rules_director on public.character_rule_versions for select to authenticated
  using ((public.my_project_capabilities(project_id)->>'can_approve_canonical')::boolean);

-- Read one row per person before the API applies its page size. Underlying
-- director-only RLS still runs as the caller, including for historical profiles.
create view public.current_character_rules with (security_invoker=true) as
  select distinct on (project_id,character_id)
    project_id,character_id,revision,profile_version,day,status,rules,knowledge
  from public.character_rule_versions order by project_id,character_id,revision desc;
revoke all on public.current_character_rules from public,anon,authenticated;
grant select on public.current_character_rules to authenticated;

create function public.character_rules_save(
  p_project uuid, p_character uuid, p_revision integer, p_profile_version integer, p_day integer,
  p_rules jsonb, p_knowledge jsonb, p_approve boolean
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  profile public.character_profiles;
  prior public.character_rule_versions;
begin
  actor := public.studio_require(p_project,4,'review character rules');
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
    raise exception 'Director required' using errcode='42501';
  end if;
  if p_approve is null or public.character_rules_valid(p_rules,p_knowledge) is not true then
    raise exception 'Enter five to seven rules and check what the character knows and lacks access to.' using errcode='22023';
  end if;

  perform 1 from public.sim_settings where project_id=p_project for update;
  if not found then
    perform 1 from public.projects where id=p_project for update;
    perform 1 from public.sim_settings where project_id=p_project for update;
  end if;
  perform 1 from public.entities where project_id=p_project and id=p_character and kind='character'
    and archived_at is null and status <> 'archived' for share;
  if not found then raise exception 'Character not found.' using errcode='PT404'; end if;
  select * into profile from public.character_profiles
    where entity_id=p_character and project_id=p_project for update;
  if not found or p_profile_version is distinct from profile.version or
      p_day is distinct from public.timeline_world_day(p_project) then
    raise exception 'The profile or story day changed. Reload before reviewing.' using errcode='PT409';
  end if;
  if public.character_fields_shifted(profile.confirmed) then
    raise exception 'Correct the shifted profile fields before reviewing rules.' using errcode='22023';
  end if;
  select * into prior from public.character_rule_versions
    where character_id=p_character and project_id=p_project order by revision desc limit 1;
  if p_revision is distinct from coalesce(prior.revision,0) then
    raise exception 'A newer review is available. Reload before saving.' using errcode='PT409';
  end if;
  -- Allow the director to edit and approve in a single pass. Following a change
  -- of day or source, save a fresh draft first. Never approve a stale snapshot.
  if p_approve and (prior.status is distinct from 'draft' or prior.profile_version is distinct from profile.version
                   or prior.day is distinct from p_day) then
    raise exception 'Save a draft against the current profile and story day first.' using errcode='PT409';
  end if;
  insert into public.character_rule_versions
    (project_id,character_id,revision,profile_version,day,status,rules,knowledge,saved_by)
    values(p_project,p_character,p_revision+1,p_profile_version,p_day,
      case when p_approve then 'approved' else 'draft' end,p_rules,p_knowledge,actor);
  return p_revision+1;
end $$;
revoke all on function public.character_rules_save(uuid,uuid,integer,integer,integer,jsonb,jsonb,boolean)
  from public,anon,authenticated;
grant execute on function public.character_rules_save(uuid,uuid,integer,integer,integer,jsonb,jsonb,boolean) to authenticated;
commit;
