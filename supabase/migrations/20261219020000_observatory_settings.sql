-- Director-only preferences. A film starts with no active exercises.
begin;
create table public.observatory_settings (
  project_id uuid primary key references public.projects on delete cascade,
  themes text[] not null default '{}',
  version integer not null default 0,
  updated_by uuid not null,
  updated_at timestamptz not null default now()
);
create table public.observatory_topics (
  series_id uuid primary key references public.ticker_series on delete cascade,
  project_id uuid not null references public.observatory_settings on delete cascade,
  topic text not null check(topic in ('claim','oversight','discovery','review','autonomy','breach','other')),
  question text not null,
  deadline text not null,
  updated_by uuid not null,
  updated_at timestamptz not null default now()
);
create index observatory_topics_project on public.observatory_topics(project_id);
alter table public.observatory_settings enable row level security;
alter table public.observatory_topics enable row level security;
revoke all on public.observatory_settings, public.observatory_topics from public,anon,authenticated;
grant select on public.observatory_settings, public.observatory_topics to authenticated;
create policy director_read on public.observatory_settings for select to authenticated
using ((public.my_project_capabilities(project_id)->>'can_approve_canonical')::boolean);
create policy director_read on public.observatory_topics for select to authenticated
using ((public.my_project_capabilities(project_id)->>'can_approve_canonical')::boolean);

-- One version covers the film configuration and its topic assignments.
create function public.observatory_save(p_project uuid,p_version integer,p_themes text[],
  p_series uuid default null,p_topic text default null,p_question text default null,p_deadline text default null)
returns integer language plpgsql security definer set search_path='' as $$
declare uid uuid; current_version integer; enabled text[];
begin
  uid := public.studio_require(p_project,4,'configure observatory');
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
    raise exception 'Director required' using errcode='42501';
  end if;
  insert into public.observatory_settings(project_id,updated_by) values(p_project,uid)
    on conflict(project_id) do nothing;
  select version,themes into current_version,enabled from public.observatory_settings
    where project_id=p_project for update;
  if current_version is distinct from p_version then raise exception 'Settings changed'; end if;
  if p_series is null then
    if p_themes is null or not (p_themes <@ array['race','evidence','control'])
       or cardinality(p_themes) <> (select count(distinct t) from unnest(p_themes) t)
       or coalesce(array_ndims(p_themes),1)<>1 or p_topic is not null then
      raise exception 'Invalid exercises';
    end if;
    enabled := p_themes;
  else
    if p_themes is not null or cardinality(enabled)=0 then raise exception 'Check exercises'; end if;
    if not exists (
      select from public.ticker_series s where s.id=p_series and s.project_id=p_project
        and s.kind='market' and s.unit='%' and s.adapter in ('polymarket','kalshi')
        and s.archived_at is null and not s.paused
        and coalesce(s.meta->>'question',s.label)=p_question and coalesce(s.meta->>'ends','')=p_deadline
        for share
    ) then raise exception 'Market changed'; end if;
    if p_topic='auto' then
      delete from public.observatory_topics where project_id=p_project and series_id=p_series;
    else
      insert into public.observatory_topics(project_id,series_id,topic,question,deadline,updated_by)
        values(p_project,p_series,p_topic,p_question,p_deadline,uid)
        on conflict(series_id) do update set topic=excluded.topic,question=excluded.question,
          deadline=excluded.deadline,updated_by=uid,updated_at=now();
    end if;
  end if;
  update public.observatory_settings set version=current_version+1,themes=enabled,
    updated_by=uid,updated_at=now() where project_id=p_project;
  return current_version+1;
end $$;
revoke all on function public.observatory_save(uuid,integer,text[],uuid,text,text,text) from public,anon;
grant execute on function public.observatory_save(uuid,integer,text[],uuid,text,text,text) to authenticated;
commit;
