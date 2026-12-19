-- A director's interpretation of a price move for one concern.
begin;
create table public.concern_influences (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects on delete cascade,
  root_id uuid not null references public.character_concerns on delete cascade,
  series_id uuid not null references public.ticker_series on delete cascade,
  day integer not null check(day>0),
  direction text not null check(direction in ('raise','lower')),
  reason text not null check(length(btrim(reason)) between 1 and 240),
  question text not null, deadline text not null,
  approved_by uuid not null, approved_at timestamptz not null default now(),
  ended_day integer check(ended_day>=day), ended_by uuid, ended_at timestamptz,
  check(num_nonnulls(ended_day,ended_by,ended_at) in (0,3))
);
create unique index influence_active on public.concern_influences(root_id,series_id) where ended_day is null;
create index influence_project on public.concern_influences(project_id,root_id);
alter table public.concern_influences enable row level security;
revoke all on public.concern_influences from public,anon,authenticated;
grant select on public.concern_influences to authenticated;
create policy influence_director on public.concern_influences for select to authenticated
using ((public.my_project_capabilities(project_id)->>'can_approve_canonical')::boolean);

-- Both direct evidence and influence use the same market/date marker.
create unique index concern_market_once on public.character_concerns
 (root_id, (split_part(note,']',1))) where withdrawn_at is null
 and note ~ '^\[market:[a-f0-9-]{36}:[0-9]{4}-[0-9]{2}-[0-9]{2}\] ';

create function public.concern_influence_set(p_project uuid,p_character uuid,p_root uuid,p_latest uuid,
 p_day integer,p_series uuid,p_previous uuid,p_direction text,p_reason text,p_question text,p_deadline text)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid; result uuid; latest public.character_concerns;
begin
 uid:=public.studio_require(p_project,4,'set market influence');
 if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
   raise exception 'Director required' using errcode='42501';
 end if;
 perform 1 from public.sim_settings where project_id=p_project for share;
 if public.timeline_world_day(p_project) is distinct from p_day then raise exception 'Day changed'; end if;
 perform 1 from public.entities where project_id=p_project and id=p_character and kind='character'
   and archived_at is null and status<>'archived' for share;
 if not found then raise exception 'Character changed'; end if;
 perform 1 from public.character_concerns where id=p_root and action='open' and project_id=p_project
   and character_id=p_character and withdrawn_at is null for update;
 if not found then raise exception 'Concern changed'; end if;
 select * into latest from public.character_concerns where root_id=p_root and withdrawn_at is null order by seq desc limit 1;
 if latest.id is distinct from p_latest or latest.action='resolve' or latest.day>p_day then
   raise exception 'Concern changed';
 end if;
 if p_previous is not null then
   update public.concern_influences set ended_day=p_day,ended_by=uid,ended_at=now()
    where id=p_previous and root_id=p_root and series_id=p_series and project_id=p_project and ended_day is null;
   if not found then raise exception 'Influence changed'; end if;
   if p_direction='remove' then return p_previous; end if;
 end if;
 perform 1 from public.ticker_series where project_id=p_project and id=p_series and kind='market'
   and unit='%' and adapter in ('polymarket','kalshi') and archived_at is null and not paused
   and coalesce(meta->>'question',label)=p_question and coalesce(meta->>'ends','')=p_deadline for share;
 if not found then raise exception 'Market changed'; end if;
 insert into public.concern_influences(project_id,root_id,series_id,day,direction,reason,question,deadline,approved_by)
 values(p_project,p_root,p_series,p_day,p_direction,btrim(p_reason),p_question,p_deadline,uid) returning id into result;
 return result;
end $$;
revoke all on function public.concern_influence_set(uuid,uuid,uuid,uuid,int,uuid,uuid,text,text,text,text) from public,anon;
grant execute on function public.concern_influence_set(uuid,uuid,uuid,uuid,int,uuid,uuid,text,text,text,text) to authenticated;
commit;
