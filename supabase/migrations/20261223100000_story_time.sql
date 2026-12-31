-- Story Time. Only approved simulation event versions feed the canon branch.
-- Private character notes, drafts, moods, effects, scripts and episode ordering
-- are not evidence of receipt. No worker, browser or director may insert rows.
-- Only a private run's own witnessed consequences feed its isolated branch.
begin;

create table public.story_time_log (
  project_id uuid not null references public.projects(id) on delete cascade,
  branch text not null check (branch ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$'),
  revision integer not null check (revision > 0),
  recorded_at timestamptz not null,
  day integer not null check (day >= 0),
  beat integer not null check (beat >= 0),
  kind text not null check (kind in ('fact','receipt','permission')),
  fact_id uuid not null,
  source text check (source in ('approved','documented','emerged','assumption')),
  source_ref text check (length(btrim(source_ref)) between 1 and 2048),
  body text check (length(btrim(body)) between 1 and 4000),
  reader_id uuid,
  channel text check (length(btrim(channel)) between 1 and 120),
  allowed boolean,
  primary key (project_id,branch,revision),
  check (case kind
    when 'fact' then source is not null and source_ref is not null and body is not null
      and reader_id is null and channel is null and allowed is null
      and (branch <> 'canon' or source = 'approved')
      and (source <> 'documented' or source_ref ~ '^https://[^/[:space:]]+(/[^[:space:]]*)?$')
    else source is null and source_ref is null and body is null and reader_id is not null
      and (channel is not null) = (kind = 'permission')
      and (allowed is not null) = (kind = 'permission') end)
);
alter table public.story_time_log enable row level security;
revoke all on public.story_time_log from public, anon, authenticated, service_role;
create unique index story_time_facts on public.story_time_log (project_id,branch,fact_id)
  where kind='fact';
create unique index story_time_receipts on public.story_time_log (project_id,branch,fact_id,reader_id)
  where kind='receipt';
create unique index story_time_permissions on public.story_time_log
  (project_id,branch,fact_id,reader_id,channel,day,beat) where kind='permission';

-- Narrow ingest for completed private runs. Only today's actual observation
-- text can cross from the saved run. The actor must also have performed the
-- same earlier action in the prior saved history, not just in today's replay.
-- No casts from untrusted legacy JSON, no grant implied, no history backfill.
create function public.story_time_observations(job public.rehearsal_runs)
returns table (reader uuid, ref text, body text)
language sql stable security definer set search_path='' as $$
  with candidates as (
    select a.id, s.n as step_num, o.n as observation_num, o.item,
           count(*) over (partition by o.item->>'id') as copies
    from public.rehearsal_runs parent
    cross join lateral jsonb_array_elements(case when jsonb_typeof(job.result#>'{run,steps}')='array'
      then job.result#>'{run,steps}' else '[]'::jsonb end) with ordinality s(item,n)
    cross join lateral jsonb_array_elements(case when jsonb_typeof(s.item->'observations')='array'
      then s.item->'observations' else '[]'::jsonb end) with ordinality o(item,n)
    join public.entities a on a.project_id=job.project_id and a.kind='character' and a.id::text=s.item->>'actor'
    where job.status='complete' and job.result->'v'='1'::jsonb
      and job.result->>'id'=job.id::text and job.result->>'generation'=job.generation::text
      and job.result->>'project'=job.project_id::text and job.result->'day'=to_jsonb(job.day)
      and job.result->'opening'=to_jsonb(job.opening)
      and job.result->>'runDate'=to_char(job.run_date,'YYYY-MM-DD')
      and parent.id=job.parent_id and parent.status='complete' and parent.project_id=job.project_id
      and parent.generation=job.generation and parent.day=job.day-1 and parent.run_date<job.run_date
      and parent.result->>'id'=parent.id::text and parent.result->'day'=to_jsonb(parent.day)
      and parent.result->>'project'=job.project_id::text and parent.result->>'generation'=job.generation::text
      and parent.result#>'{seed,day}'=job.result#>'{seed,day}'
      and job.result#>'{seed,actors}' @> jsonb_build_array(jsonb_build_object('id',a.id))
      and s.item->'day'=to_jsonb(job.day) and o.item->'day'=s.item->'day'
      and o.item->>'actor'=a.id::text and o.item->>'kind' in ('silence','ask','discovery','checked')
      and jsonb_typeof(o.item->'text')='string' and length(btrim(o.item->>'text')) between 1 and 4000
      and jsonb_typeof(o.item->'request')='string' and length(btrim(o.item->>'request'))>0
      and jsonb_typeof(o.item->'actionDay')='number' and o.item->>'actionDay' ~ '^[1-9][0-9]{0,9}$'
      and jsonb_typeof(job.result#>'{seed,day}')='number'
      and job.result#>'{seed,day}' <= o.item->'actionDay' and o.item->'actionDay'<s.item->'day'
      and o.item->>'id'='["exchange",' || (o.item->'actor')::text || ',' || (o.item->'request')::text ||
        ',' || (o.item->'actionDay')::text || ',' || (o.item->'kind')::text || ']'
      and exists (
        select from jsonb_array_elements(case when jsonb_typeof(job.result#>'{run,steps}')='array'
          then job.result#>'{run,steps}' else '[]'::jsonb end) earlier
        where earlier->>'actor'=a.id::text and earlier->'day'=o.item->'actionDay'
          and coalesce(earlier#>'{dispatch,request}',earlier#>'{answer,request}')=o.item->'request'
          and parent.result#>'{run,steps}' @> jsonb_build_array(earlier)
      )
  )
  select id, 'rehearsal_runs/' || job.id || '/run/steps/' || (step_num-1) ||
    '/observations/' || (observation_num-1), item->>'text'
  from candidates where copies=1 order by step_num,observation_num
$$;
revoke all on function public.story_time_observations(public.rehearsal_runs)
  from public,anon,authenticated,service_role;

-- Reject mutations even from a privileged ingestion routine. Preserve only
-- the existing whole-project purge cascade. Serialize each revision stream
-- so racing writes cannot make a later commit appear before a pinned prefix.
create function public.story_time_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  prior public.story_time_log;
  previous_time timestamptz;
  approved_title text;
begin
  if tg_op <> 'INSERT' then
    if tg_op='DELETE' and not exists(select from public.projects where id=old.project_id) then
      return old;
    end if;
    raise exception 'Story history is append-only.' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.project_id::text || '/' || new.branch,0));
  select revision,recorded_at into new.revision,previous_time from public.story_time_log
    where project_id=new.project_id and branch=new.branch order by revision desc limit 1;
  new.revision := coalesce(new.revision,0)+1;
  new.recorded_at := greatest(clock_timestamp(),previous_time);

  if new.kind='fact' then
    if new.source='approved' then
      -- Never trust caller-supplied prose or an assertion of approval.
      select left(coalesce(nullif(btrim(v.data->>'title'),''),'Approved story event'),4000)
        into approved_title
        from public.sim_events e join public.sim_event_versions v
          on v.event_id=e.id and v.project_id=e.project_id and v.version=e.approved_version
        where e.project_id=new.project_id and e.id=new.fact_id and e.day=new.day
          and e.status='approved' and e.approved_version=e.current_version
          and new.beat=2147483647
          and new.source_ref='sim_events/' || e.id || '/v' || v.version;
      if not found then raise exception 'Missing approved source version.' using errcode='22023'; end if;
      new.body := approved_title;
    elsif new.source='emerged' and not exists (
      select from public.rehearsal_runs r cross join lateral public.story_time_observations(r) o
        where r.project_id=new.project_id and 'run:'||r.id=new.branch and r.day=new.day
          and new.beat=2147483647 and o.ref=new.source_ref and o.body=new.body
    ) then
      raise exception 'Missing recorded action in this rehearsal.' using errcode='22023';
    end if;
  else
    if not exists (select from public.entities where project_id=new.project_id and id=new.reader_id
        and kind='character') then
      raise exception 'Reader must be a character in this project.' using errcode='22023';
    end if;
    select * into prior from public.story_time_log
      where project_id=new.project_id and branch=new.branch and fact_id=new.fact_id
        and (case when new.kind='receipt' then kind='fact'
             else kind='receipt' and reader_id=new.reader_id end);
    if not found or (prior.day,prior.beat) > (new.day,new.beat) then
      raise exception 'Earlier evidence or receipt required in this history.' using errcode='22023';
    end if;
    if new.kind='receipt' and prior.source='emerged' and not exists (
      select from public.rehearsal_runs r cross join lateral public.story_time_observations(r) o
        where r.project_id=new.project_id and 'run:'||r.id=new.branch and r.day=new.day
          and o.ref=prior.source_ref and o.reader=new.reader_id
    ) then
      raise exception 'Observation is private to the recorded recipient.' using errcode='22023';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.story_time_guard() from public,anon,authenticated,service_role;
create trigger story_time_guard before insert or update or delete on public.story_time_log
  for each row execute function public.story_time_guard();

-- sim_events have no trustworthy within-day timestamp. Conservatively expose
-- them at the end of that day. Backfill at installation time, never backdate.
create function public.story_time_capture_approval() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.story_time_log(project_id,branch,day,beat,kind,fact_id,source,source_ref)
    values(new.project_id,'canon',new.day,2147483647,'fact',new.id,'approved',
      'sim_events/' || new.id || '/v' || new.approved_version);
  return null;
end $$;
revoke all on function public.story_time_capture_approval() from public,anon,authenticated,service_role;
lock table public.sim_events in share row exclusive mode;
insert into public.story_time_log(project_id,branch,day,beat,kind,fact_id,source,source_ref)
  select e.project_id,'canon',e.day,2147483647,'fact',e.id,'approved',
    'sim_events/' || e.id || '/v' || e.approved_version
  from public.sim_events e join public.sim_event_versions v
    on v.event_id=e.id and v.project_id=e.project_id and v.version=e.approved_version
  where e.status='approved' and e.current_version=e.approved_version
  order by e.project_id,e.day,e.id;
create trigger story_time_approval after update of status on public.sim_events
  for each row when (new.status='approved' and old.status is distinct from new.status)
  execute function public.story_time_capture_approval();

-- Bind the private receipt branch to the individual run, not its generation.
-- A reset can keep the generation while abandoning the parent world.
create function public.story_time_capture_observations() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  observation record;
  fact uuid;
begin
  for observation in select * from public.story_time_observations(new) loop
    fact := gen_random_uuid();
    insert into public.story_time_log(project_id,branch,day,beat,kind,fact_id,source,source_ref,body)
      values(new.project_id,'run:'||new.id,new.day,2147483647,'fact',fact,'emerged',
        observation.ref,observation.body);
    insert into public.story_time_log(project_id,branch,day,beat,kind,fact_id,reader_id)
      values(new.project_id,'run:'||new.id,new.day,2147483647,'receipt',fact,observation.reader);
  end loop;
  return null;
exception when data_exception or integrity_constraint_violation then
  -- No partial projection on malformed legacy data. No error details or
  -- private text in logs. The saved rehearsal remains the primary record.
  raise warning 'Skipped an invalid rehearsal observation projection.';
  return null;
end $$;
revoke all on function public.story_time_capture_observations() from public,anon,authenticated,service_role;
create trigger story_time_observations after update of status on public.rehearsal_runs
  for each row when (old.status='running' and new.status='complete')
  execute function public.story_time_capture_observations();

-- One read snapshot. First bound both clocks and the pinned branch revision.
-- Then filter to the named observer. A grant never creates an observation.
-- Missing permission means no disclosure. Return the latest state per channel.
create function public.story_time_as_of(
  p_project uuid, p_branch text, p_day integer, p_beat integer default 2147483647,
  p_reader uuid default null, p_revision integer default null, p_recorded_at timestamptz default null
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  cutoff timestamptz := least(p_recorded_at,statement_timestamp());
  result jsonb;
begin
  perform public.studio_require(p_project,4,'read story history');
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
    raise exception 'Director access required.' using errcode='42501';
  end if;
  if p_branch is null or p_branch !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$'
     or p_day is null or p_day<0 or p_beat is null or p_beat<0 or p_revision<0
     or not isfinite(cutoff) then
    raise exception 'Invalid story cutoff.' using errcode='22023';
  end if;
  if p_reader is not null and not exists (select from public.entities
    where project_id=p_project and id=p_reader and kind='character') then
    raise exception 'Reader unavailable.' using errcode='22023';
  end if;
  with visible as materialized (
    select * from public.story_time_log where project_id=p_project and branch=p_branch
      and (day,beat)<=(p_day,p_beat) and recorded_at<=cutoff
      and (p_revision is null or revision<=p_revision)
      and (p_reader is null or reader_id=p_reader or kind='fact')
  ), grants as (
    select distinct on (fact_id,reader_id,channel) * from visible where kind='permission'
      order by fact_id,reader_id,channel,day desc,beat desc
  ), permissions as (
    select fact_id,reader_id,jsonb_agg(jsonb_build_object('channel',channel,'day',day,'beat',beat,
      'allowed',allowed,'revision',revision,'recordedAt',recorded_at) order by channel) as items
      from grants group by fact_id,reader_id
  ), receipts as (
    select r.fact_id,jsonb_agg(jsonb_build_object('reader',r.reader_id,'day',r.day,'beat',r.beat,
      'revision',r.revision,'recordedAt',r.recorded_at,'permissions',coalesce(p.items,'[]'::jsonb))
      order by r.day,r.beat,r.reader_id) as items
      from visible r left join permissions p using(fact_id,reader_id)
      where r.kind='receipt' group by r.fact_id
  ), known as (
    select f.*,r.items from visible f left join receipts r using(fact_id)
      where f.kind='fact' and (p_reader is null or r.items is not null)
  ), history as (
    select max(v.revision) as revision,max(v.recorded_at) as recorded_at
      from visible v join known k using(fact_id)
  )
  select jsonb_build_object('project',p_project,'branch',p_branch,'day',p_day,'beat',p_beat,
    'reader',p_reader,'revision',coalesce(h.revision,0),'recordedAt',coalesce(h.recorded_at,cutoff),
    'facts',coalesce((select jsonb_agg(jsonb_build_object('id',fact_id,'day',day,'beat',beat,
      'source',source,'sourceRef',source_ref,'text',body,'revision',revision,'recordedAt',recorded_at,
      'receipts',coalesce(items,'[]'::jsonb)) order by day,beat,revision) from known),'[]'::jsonb))
    into result from history h;
  return result;
end $$;
revoke all on function public.story_time_as_of(uuid,text,integer,integer,uuid,integer,timestamptz)
  from public,anon,authenticated,service_role;
grant execute on function public.story_time_as_of(uuid,text,integer,integer,uuid,integer,timestamptz)
  to authenticated;
commit;
