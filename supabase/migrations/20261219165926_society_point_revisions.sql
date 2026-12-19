-- Keep the current survey table for live readers. Capture changes from the
-- existing service-role upsert in the same transaction, including old clients.
begin;

create table public.society_point_revisions (
  id bigint generated always as identity primary key,
  series text not null,
  period date not null,
  source_id text not null references public.society_sources(id),
  value numeric not null,
  recorded_at timestamptz not null default clock_timestamp()
);
create index society_point_revisions_as_of
  on public.society_point_revisions(series, period, recorded_at desc, id desc);

-- Public surveys have the same signed-in visibility as society_points. Only
-- the service can append values, and it cannot supply the database timestamp.
alter table public.society_point_revisions enable row level security;
create policy society_point_revisions_read on public.society_point_revisions
  for select to authenticated using (true);
revoke all on public.society_point_revisions from public, anon, authenticated, service_role;
revoke all on sequence public.society_point_revisions_id_seq from public, anon, authenticated, service_role;
grant select on public.society_point_revisions to authenticated, service_role;
grant insert (series, period, source_id, value) on public.society_point_revisions to service_role;

-- An older fetch can finish after a newer one. The upsert already holds the
-- row lock, so check the most recent fetch even on an unchanged reading.
create function public.society_skip_stale_point()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  return null;
end $$;

create function public.society_record_point()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.society_point_revisions (series, period, source_id, value)
    values (new.series, new.period, new.source_id, new.value);
  return null;
end $$;
revoke all on function public.society_skip_stale_point(), public.society_record_point()
  from public, anon, authenticated, service_role;

-- Readers can continue during installation. Hold writes until the seed and
-- triggers commit together. Old fetch times are the only dates we can verify.
lock table public.society_points in share row exclusive mode;
insert into public.society_point_revisions (series, period, source_id, value, recorded_at)
  select series, period, source_id, value, fetched_at from public.society_points;

create trigger society_skip_stale_point before update on public.society_points
  for each row when (new.fetched_at < old.fetched_at)
  execute function public.society_skip_stale_point();
create trigger society_first_observation after insert on public.society_points
  for each row execute function public.society_record_point();
create trigger society_revised_observation after update on public.society_points
  for each row when (new.value is distinct from old.value or new.source_id is distinct from old.source_id)
  execute function public.society_record_point();

-- One consistent snapshot for the whole ten-year comparison. Returning a scalar
-- array avoids the REST row limit and avoids mixing pages from different runs.
create function public.society_points_at(p_series text[], p_since date, p_through date)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(r order by r.series, r.period), '[]'::jsonb)
  from (
    select distinct on (h.series, h.period)
      h.series, h.period, h.value, h.source_id, h.recorded_at as fetched_at,
      min(h.recorded_at) over versions as first_recorded_at,
      count(*) over versions > 1 as revised
    from public.society_point_revisions h
    where h.series = any(p_series)
      and h.period between p_since and p_through
      and h.recorded_at >= (h.period::timestamp at time zone 'UTC')
      and h.recorded_at < ((p_through + 1)::timestamp at time zone 'UTC')
    window versions as (partition by h.series, h.period)
    order by h.series, h.period, h.recorded_at desc, h.id desc
  ) r
$$;
revoke all on function public.society_points_at(text[], date, date) from public, anon;
grant execute on function public.society_points_at(text[], date, date) to authenticated, service_role;

commit;
