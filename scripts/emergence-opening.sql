-- Director-only input for the single frozen Emergence opening. One read-only
-- snapshot, no rehearsal outputs, private rule text, knowledge or frame notes.
-- Use psql -XAt -v ON_ERROR_STOP=1 -v project=... -f ... to a private pipe.
with scope as (
  select p.id as project_id, s.clock_day+1 as day, coalesce(s.buffer_anchor,
    (select min(run_date) from public.bubble_snapshots b where b.project_id=p.id)) as anchor
  from public.projects p join public.sim_settings s on s.project_id=p.id
  where p.id=:'project'::uuid and p.name='Emergence' and s.clock_day=0
), frames as (
  select f.*, encode(sha256(convert_to(v.facts::text,'UTF8')),'hex') as fingerprint
  from public.approved_relationship_frames f join scope using(project_id)
  join public.relationship_frame_versions v using(project_id, kind, revision)
  where v.status='approved'
), people as (
  select e.id, e.name, e.metadata->>'cast_role' as role, r.revision, r.profile_version, r.day, r.moves,
    encode(sha256(convert_to(jsonb_build_array(r.rules,r.knowledge)::text,'UTF8')),'hex') as fingerprint,
    coalesce(s.start_stress,0) as stress, coalesce(s.start_happiness,0) as happiness,
    coalesce(t.stress,s.start_stress,0) as "restStress", coalesce(t.happiness,s.start_happiness,0) as "restHappiness",
    coalesce(t.recovery,20) as rate, coalesce(t.threshold,60) as threshold
  from scope p join public.approved_character_rules r on r.project_id=p.project_id and r.day=p.day
  join public.entities e on e.project_id=p.project_id and e.id=r.character_id
  left join public.sim_char_states s on s.project_id=p.project_id and s.character_id=e.id
  left join lateral (select * from public.character_temperaments x where x.project_id=p.project_id
    and x.character_id=e.id and x.day<=p.day order by version desc limit 1) t on true
  where e.id in (select hub_id from frames union select other_id from frames)
), aims as (
  select a.id, a.character_id, a.title, a.kind, a.settle_when as test, a.intensity, coalesce(a.fade,0) as fade,
    a.stake_id as stake, a.action, a.seq, a.note ~ '^\[(news|market):' as used
  from public.character_concerns a join scope p using(project_id)
  where a.character_id in (select id from people) and a.day<=p.day and a.withdrawn_at is null
), stakes as (
  select b.id,b.character_id,b.day,b.body,(b.details->>'weight')::integer as weight,e.name,
    exists(select from public.character_beats x where x.project_id=b.project_id and x.character_id=b.character_id
      and x.id=b.parent_id and x.day<=p.day and x.kind='Commitment' and x.withdrawn_at is null) as committed
  from public.character_beats b join scope p using(project_id) join people e on e.id=b.character_id
  where b.id in (select stake from aims) and b.kind='Stake' and b.day<=p.day and b.withdrawn_at is null
), influences as (
  select i.id,i.root_id,i.series_id,i.question,i.deadline,i.direction,i.day,i.reason
  from public.concern_influences i join scope p using(project_id)
  where i.root_id in (select id from aims) and i.ended_day is null and i.day<=p.day
), markets as (
  select s.id,s.adapter,coalesce(s.meta->>'question',s.label) as question,coalesce(s.meta->>'ends','') as deadline,
    s.paused,true as local,'' as url,'' as ref,'Emergence' as film
  from public.ticker_series s join scope p using(project_id)
  where s.id in (select series_id from influences) and s.kind='market' and s.unit='%' and s.archived_at is null
    and s.adapter in ('polymarket','kalshi')
), prices as (
  select t.series_id,t.day,t.value,t.fetched_at from public.ticker_points t cross join scope p
  where t.series_id in (select id from markets where not paused) and t.day between p.anchor-2 and p.anchor+29
), rules as (
  select x.character_id,x.when_text,x.stress,x.happiness,x.id
  from public.sim_rules x join scope p using(project_id)
  where x.character_id in (select id from people) and x.family='character' and x.enabled
    and x.effective_day<=p.day and x.archived_at is null
), snapshots as (
  select b.character_id,b.run_date,b.updated_at,
    coalesce((select jsonb_agg(item - 'matched' - 'propose' - 'update_of' order by ord)
      from jsonb_array_elements(b.items) with ordinality as x(item,ord)), '[]') as items
  from public.bubble_snapshots b join scope p using(project_id)
  where b.character_id in (select id from people) and b.run_date between p.anchor-7 and p.anchor+29
)
select jsonb_build_object(
  'project',p.project_id,'day',p.day,'anchor',p.anchor,'today','2026-12-23',
  'people',(select jsonb_agg(x order by id) from people x),
  'frames',(select jsonb_agg(x order by kind) from frames x),
  'aims',(select jsonb_agg(x order by seq) from aims x),
  'stakes',coalesce((select jsonb_agg(x order by id) from stakes x),'[]'),
  'rules',(select jsonb_agg(to_jsonb(x)-'id' order by id) from rules x),
  'snapshots',(select jsonb_agg(x order by run_date,character_id) from snapshots x),
  'influences',(select jsonb_agg(x order by id) from influences x),
  'markets',(select jsonb_agg(x order by id) from markets x),
  'prices',(select jsonb_agg(x order by series_id,day) from prices x),
  'unsupported',(
    exists(select from public.rehearsal_beats where project_id=p.project_id and start_day=p.day)
    or exists(select from public.sim_state_changes where project_id=p.project_id and day<=p.day
        and character_id in (select id from people))
    or exists(select from public.relationship_arcs where project_id=p.project_id and day<=p.day
        and speaker in (select id from people) and partner in (select id from people))
    or exists(select from public.market_stakes where project_id=p.project_id and ended_day is null
        and stake_id in (select stake from aims))
    or to_regclass('public.character_perspectives') is not null)
) as opening from scope p;
