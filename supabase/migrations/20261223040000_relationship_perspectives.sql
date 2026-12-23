-- Pair drafts are private to the director. Approving one makes only a closed
-- vocabulary of choices available to rehearsal, never free text.
begin;

create function public.relationship_frame_valid(k text, f jsonb, p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  fact_keys constant text[] := array['hubWork','otherWork','standing','exchange','hubReading','otherReading'];
  side_keys constant text[] := array['rule','knowledge','behavior','outlook'];
  who text;
  s jsonb;
  allowed text[];
begin
  if k is null or k not in ('research','home') or jsonb_typeof(f) is distinct from 'object'
      or jsonb_typeof(p) is distinct from 'object' then return false; end if;
  if not f ?& fact_keys or f - fact_keys <> '{}'::jsonb
      or not p ?& array['hub','other'] or p - array['hub','other'] <> '{}'::jsonb
      or exists(select from jsonb_each(f) e where jsonb_typeof(e.value)<>'string'
          or length(e.value #>> '{}')>500 or e.value #>> '{}' !~ '[^[:space:]]') then
    return false;
  end if;
  foreach who in array array['hub','other'] loop
    s := p->who;
    if jsonb_typeof(s) is distinct from 'object' then return false; end if;
    allowed := case
      when k='research' and who='hub' then array['recheck','explain']
      when k='research' then array['share','challenge']
      when who='hub' then array['defer','protect']
      else array['pursue','ask'] end;
    if not s ?& side_keys or s - side_keys <> '{}'::jsonb
        or jsonb_typeof(s->'rule') <> 'number' or s->>'rule' !~ '^[1-7]$'
        or (s->>'behavior'=any(allowed)) is not true
        or (s->>'knowledge' in ('knows','suspects','misbeliefs','conceals','unknown')) is not true
        or (s->>'outlook' in ('open','guarded','strained')) is not true then
      return false;
    end if;
  end loop;
  return true;
end $$;
revoke all on function public.relationship_frame_valid(text,jsonb,jsonb) from public,anon,authenticated,service_role;

create table public.relationship_frame_versions (
  project_id uuid not null,
  kind text not null check(kind in ('research','home')),
  revision integer not null check(revision>0),
  seq bigint generated always as identity unique,
  status text not null check(status in ('draft','approved')),
  hub_id uuid not null,
  other_id uuid not null,
  hub_revision integer not null,
  other_revision integer not null,
  concern_id uuid not null references public.character_concerns(id) on delete cascade,
  facts jsonb not null,
  policy jsonb not null,
  -- The invoker view only needs a column grant on approved codes, not draft choices.
  approved_policy jsonb generated always as (case when status='approved' then policy end) stored,
  saved_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  primary key(project_id,kind,revision),
  foreign key(project_id,hub_id) references public.entities(project_id,id) on delete cascade,
  foreign key(project_id,other_id) references public.entities(project_id,id) on delete cascade,
  foreign key(hub_id,hub_revision) references public.character_rule_versions(character_id,revision) on delete cascade,
  foreign key(other_id,other_revision) references public.character_rule_versions(character_id,revision) on delete cascade,
  check(hub_id<>other_id),
  check(public.relationship_frame_valid(kind,facts,policy))
);
alter table public.relationship_frame_versions enable row level security;
revoke all on public.relationship_frame_versions from public,anon,authenticated,service_role;
grant select on public.relationship_frame_versions to authenticated;
grant select(project_id,kind,revision,seq,hub_id,other_id,hub_revision,other_revision,concern_id,approved_policy)
  on public.relationship_frame_versions to service_role;
create policy relationship_frame_director on public.relationship_frame_versions for select to authenticated
  using ((public.my_project_capabilities(project_id)->>'can_approve_canonical')::boolean);

-- The director needs the latest approval for both people even when a newer
-- 9.1 draft exists. A changed profile invalidates the approval. A new day does not.
create view public.approved_character_rules with (security_invoker=true) as
  select a.* from (
    select distinct on(project_id,character_id)
      project_id,character_id,revision,profile_version,day,status,rules,knowledge,moves
    from public.character_rule_versions where status='approved'
    order by project_id,character_id,revision desc
  ) a join public.character_profiles p on p.project_id=a.project_id
       and p.entity_id=a.character_id and p.version=a.profile_version;

create view public.current_relationship_frames with (security_invoker=true) as
  select distinct on(project_id,kind)
    project_id,kind,revision,status,hub_id,other_id,hub_revision,other_revision,concern_id,facts,policy
  from public.relationship_frame_versions order by project_id,kind,revision desc;
revoke all on public.approved_character_rules,public.current_relationship_frames from public,anon,authenticated,service_role;
grant select on public.approved_character_rules,public.current_relationship_frames to authenticated;

-- Rank before checking either source, so an outdated approval cannot revive
-- an older decision. Rehearsal checks concern activity for the actual scene day.
create view public.approved_relationship_frames with (security_invoker=true) as
  with approved as (
    select distinct on(project_id,kind)
      project_id,kind,revision,seq,hub_id,other_id,hub_revision,other_revision,concern_id,approved_policy as policy
    from public.relationship_frame_versions where approved_policy is not null
    order by project_id,kind,revision desc
  ), sources as (
    select r.project_id,r.character_id,r.revision from (
      select distinct on(project_id,character_id) project_id,character_id,revision,profile_version
      from public.character_rule_versions where status='approved'
      order by project_id,character_id,revision desc
    ) r join public.character_profiles p on p.project_id=r.project_id
       and p.entity_id=r.character_id and p.version=r.profile_version
    join public.entities e on e.project_id=r.project_id and e.id=r.character_id
       and e.kind='character' and e.archived_at is null and e.status<>'archived'
       and e.metadata->>'cast_role' in ('protagonist','antagonist','supporting')
  )
  select a.project_id,a.kind,a.revision,a.hub_id,a.other_id,a.hub_revision,a.other_revision,a.concern_id,a.policy
  from approved a
  join sources h on h.project_id=a.project_id and h.character_id=a.hub_id and h.revision=a.hub_revision
  join sources o on o.project_id=a.project_id and o.character_id=a.other_id and o.revision=a.other_revision
  -- If a replaced cast member returns, never reactivate a conflicting older
  -- slot behind the director's back. Slot-local revision numbers cannot order this.
  where not exists(select from approved b where b.project_id=a.project_id and b.kind<>a.kind
    and b.seq>a.seq and (b.hub_id<>a.hub_id or b.other_id=a.other_id));
revoke all on public.approved_relationship_frames from public,anon,authenticated,service_role;
grant select on public.approved_relationship_frames to authenticated,service_role;

create function public.relationship_frame_save(
  p_project uuid,p_kind text,p_revision integer,p_hub uuid,p_other uuid,
  p_hub_revision integer,p_other_revision integer,p_concern uuid,p_facts jsonb,p_policy jsonb,p_approve boolean
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  prior public.relationship_frame_versions;
  peer public.approved_relationship_frames;
  today integer;
  who text;
  person uuid;
  expected integer;
  available integer;
  known text;
  root_fade integer;
  last_action text;
  level_today bigint;
begin
  actor := public.studio_require(p_project,4,'review a relationship');
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
    raise exception 'Director required' using errcode='42501';
  end if;
  if p_approve is null or p_hub is null or p_other is null or p_hub=p_other or p_concern is null
     or public.relationship_frame_valid(p_kind,p_facts,p_policy) is not true then
    raise exception 'Check the participants, relationship and both perspectives.' using errcode='22023';
  end if;

  -- Same first-day and open-day locks as character_rules_save. Serialize both
  -- slots, including two simultaneous first approvals, before comparing heads.
  perform 1 from public.sim_settings where project_id=p_project for update;
  if not found then
    perform 1 from public.projects where id=p_project for update;
    perform 1 from public.sim_settings where project_id=p_project for update;
  end if;
  today := public.timeline_world_day(p_project);
  select * into prior from public.relationship_frame_versions
    where project_id=p_project and kind=p_kind order by revision desc limit 1;
  if p_revision is distinct from coalesce(prior.revision,0) then
    raise exception 'A newer relationship revision is available. Reload before saving.' using errcode='PT409';
  end if;
  if p_approve then
    if prior.status is distinct from 'draft' or prior.hub_id is distinct from p_hub
       or prior.other_id is distinct from p_other or prior.concern_id is distinct from p_concern
       or prior.hub_revision is distinct from p_hub_revision or prior.other_revision is distinct from p_other_revision then
      raise exception 'Save a draft with these sources before approving.' using errcode='PT409';
    end if;
    select * into peer from public.approved_relationship_frames
      where project_id=p_project and kind<>p_kind;
    if found and (peer.hub_id<>p_hub or peer.other_id=p_other) then
      raise exception 'The two approved relationships must share one central character and have different partners.' using errcode='PT409';
    end if;
  end if;

  -- Lock both profiles in deterministic order before reading pinned versions.
  perform 1 from public.entities where project_id=p_project and id in (p_hub,p_other)
    and kind='character' and archived_at is null and status<>'archived'
    and metadata->>'cast_role' in ('protagonist','antagonist','supporting') order by id for share;
  get diagnostics available = row_count;
  if available<>2 then raise exception 'Character unavailable.' using errcode='PT404'; end if;
  perform 1 from public.character_profiles where project_id=p_project and entity_id in (p_hub,p_other)
    order by entity_id for share;
  foreach who in array array['hub','other'] loop
    person := case when who='hub' then p_hub else p_other end;
    expected := case when who='hub' then p_hub_revision else p_other_revision end;
    select jsonb_array_length(r.rules),r.knowledge->>(p_policy->who->>'knowledge')
      into available,known from public.approved_character_rules r
      where r.project_id=p_project and r.character_id=person and r.revision=expected;
    if not found then
      raise exception 'The approved rules or profile changed. Review both participants.' using errcode='PT409';
    end if;
    if (p_policy->who->>'rule')::integer>available or
        (p_policy->who->>'knowledge'<>'unknown' and coalesce(known,'') !~ '[^[:space:]]') then
      raise exception 'Choose an approved rule and a supported knowledge state for each person.' using errcode='22023';
    end if;
  end loop;

  -- The partner initiates the encounter. Re-read the latest non-withdrawn
  -- entry under the same root lock as concern_approve on both save and approval.
  select fade into root_fade from public.character_concerns
    where project_id=p_project and character_id=p_other and id=p_concern and root_id=p_concern
      and action='open' and withdrawn_at is null and day<=today for share;
  if not found then raise exception 'The opening concern changed.' using errcode='PT409'; end if;
  select action,intensity-root_fade::bigint*(today-day) into last_action,level_today
    from public.character_concerns where project_id=p_project and character_id=p_other
      and root_id=p_concern and withdrawn_at is null and day<=today
    order by day desc,seq desc limit 1 for share;
  if not found or last_action='resolve' or level_today<=0 then
    raise exception 'Choose an active concern for the partner.' using errcode='PT409';
  end if;
  insert into public.relationship_frame_versions(
    project_id,kind,revision,status,hub_id,other_id,hub_revision,other_revision,concern_id,facts,policy,saved_by
  ) values (
    p_project,p_kind,p_revision+1,case when p_approve then 'approved' else 'draft' end,
    p_hub,p_other,p_hub_revision,p_other_revision,p_concern,p_facts,p_policy,actor
  );
  return p_revision+1;
end $$;
revoke all on function public.relationship_frame_save(uuid,text,integer,uuid,uuid,integer,integer,uuid,jsonb,jsonb,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.relationship_frame_save(uuid,text,integer,uuid,uuid,integer,integer,uuid,jsonb,jsonb,boolean)
  to authenticated;
commit;
