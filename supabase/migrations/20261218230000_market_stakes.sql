-- Director annotations on a film's own subscriptions. Public contract wording is
-- frozen so a changed question or deadline requires a fresh decision.
begin;
create table public.market_stakes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects on delete cascade,
  series_id uuid not null references public.ticker_series on delete cascade,
  stake_id uuid not null references public.character_beats on delete cascade,
  day integer not null check(day>0),
  relation text not null check(relation in ('yes','no','context')),
  question text not null,
  deadline text not null,
  approved_by uuid not null,
  approved_at timestamptz not null default now(),
  unique(series_id,stake_id)
);
create index market_stakes_film on public.market_stakes(project_id,day);
alter table public.market_stakes enable row level security;
revoke all on public.market_stakes from public,anon,authenticated;
grant select on public.market_stakes to authenticated;
create policy director_read on public.market_stakes for select to authenticated
using ((public.my_project_capabilities(project_id)->>'can_approve_canonical')::boolean);

create function public.market_stake_link(p_project uuid,p_series uuid,p_stake uuid,p_relation text,
  p_question text,p_deadline text,p_day integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid; result uuid;
begin
  uid := public.studio_require(p_project,4,'link market to stake');
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
    raise exception 'Director required' using errcode='42501';
  end if;
  if p_day is distinct from public.timeline_world_day(p_project) or not exists (
    select from public.character_beats b join public.entities e on e.id=b.character_id
    where b.id=p_stake and b.project_id=p_project and b.kind='Stake' and b.withdrawn_at is null
    and b.day<=p_day and e.project_id=p_project and e.archived_at is null for update of b
  ) then raise exception 'Stake or day changed'; end if;
  if not exists (
    select from public.ticker_series s where s.id=p_series and s.project_id=p_project
    and s.kind='market' and s.unit='%' and s.adapter in ('kalshi','polymarket')
    and s.archived_at is null and not s.paused
    and coalesce(s.meta->>'question',s.label)=p_question and coalesce(s.meta->>'ends','')=p_deadline
    for update
  ) then raise exception 'Market changed'; end if;
  insert into public.market_stakes(project_id,series_id,stake_id,day,relation,question,deadline,approved_by)
    values(p_project,p_series,p_stake,p_day,p_relation,p_question,p_deadline,uid) returning id into result;
  return result;
end $$;

create function public.market_stake_unlink(p_project uuid,p_link uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.studio_require(p_project,4,'unlink market');
  if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
    raise exception 'Director required' using errcode='42501';
  end if;
  delete from public.market_stakes where project_id=p_project and id=p_link;
end $$;
revoke all on function public.market_stake_link(uuid,uuid,uuid,text,text,text,int), public.market_stake_unlink(uuid,uuid) from public,anon;
grant execute on function public.market_stake_link(uuid,uuid,uuid,text,text,text,int), public.market_stake_unlink(uuid,uuid) to authenticated;
commit;
