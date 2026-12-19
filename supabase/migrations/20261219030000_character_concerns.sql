-- A concern is a director-approved history, separate from the mood and simulation ledgers.
begin;
create table public.character_concerns (
 id uuid primary key default gen_random_uuid(),
 seq bigint generated always as identity unique,
 project_id uuid not null references public.projects on delete cascade,
 character_id uuid not null references public.entities on delete cascade,
 root_id uuid not null references public.character_concerns(id) on delete cascade,
 day integer not null check(day>0),
 action text not null check(action in ('open','reinforce','counter','resolve','reopen')),
 intensity integer not null check(intensity between 0 and 100),
 note text not null check(length(btrim(note)) between 1 and 600),
 event_id uuid,
 event_version integer,
 event_title text,
 event_day integer,
 -- Only the opening entry defines the concern.
 kind text check(kind in ('Fear','Aspiration')),
 title text check(length(btrim(title)) between 1 and 180),
 settle_when text check(length(btrim(settle_when)) between 1 and 400),
 fade integer check(fade in (0,2,5,10)),
 stake_id uuid references public.character_beats(id) on delete set null,
 use_in_room boolean not null default false,
 approved_by uuid not null,
 approved_at timestamptz not null default now(),
 withdrawn_at timestamptz,
 withdrawn_by uuid,
 withdrawal_reason text,
 check ((action='open')=(id=root_id)),
 check (action<>'open' or num_nonnulls(kind,title,settle_when,fade)=4),
 check (num_nonnulls(withdrawn_at,withdrawn_by,withdrawal_reason) in (0,3))
);
create index concerns_order on public.character_concerns(project_id,character_id,day,seq);
create index concerns_history on public.character_concerns(root_id,seq);
create unique index concerns_one_event on public.character_concerns(root_id,event_id)
 where event_id is not null and withdrawn_at is null;
create unique index concerns_one_title on public.character_concerns(character_id,lower(title))
 where action='open' and withdrawn_at is null;
alter table public.character_concerns enable row level security;
revoke all on public.character_concerns from public,anon,authenticated;
grant select on public.character_concerns to authenticated;
create policy concern_director_read on public.character_concerns for select to authenticated
 using ((public.my_project_capabilities(project_id)->>'can_approve_canonical')::boolean);

create function public.concern_approve(
 p_project uuid,p_character uuid,p_day integer,p_action text,p_note text,p_intensity integer,
 p_root uuid default null,p_previous uuid default null,p_event uuid default null,p_kind text default null,
 p_title text default null,p_settle_when text default null,p_fade integer default null,
 p_stake uuid default null,p_use_in_room boolean default false
) returns uuid language plpgsql security definer set search_path='' as $$
declare
 uid uuid; new_id uuid:=gen_random_uuid(); root public.character_concerns; prev public.character_concerns;
 event_label text; event_v integer; event_d integer; current_level integer;
 reason text:=btrim(regexp_replace(p_note,'[[:space:]]+',' ','g'));
begin
 uid:=public.studio_require(p_project,4,'approve a concern');
 if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
   raise exception 'Director required' using errcode='42501';
 end if;
 -- Lock the same clock used by sim_day_close, including the first day.
 perform public.sim_settings_row(p_project);
 perform 1 from public.sim_settings where project_id=p_project for share;
 if p_day is distinct from public.timeline_world_day(p_project) then raise exception 'Day changed'; end if;
 perform 1 from public.entities where id=p_character and project_id=p_project and kind='character'
   and archived_at is null and status<>'archived' for share;
 if not found then raise exception 'Character unavailable'; end if;
 if reason is null or length(reason) not between 1 and 600 then raise exception 'Explain the change'; end if;
 if p_action='open' then
   if p_root is not null or p_previous is not null or p_intensity not between 1 and 100 then
     raise exception 'Invalid opening';
   end if;
   if p_stake is not null then
     perform 1 from public.character_beats where id=p_stake and project_id=p_project
       and character_id=p_character and kind='Stake' and day<=p_day and withdrawn_at is null for share;
     if not found then raise exception 'Stake unavailable'; end if;
   end if;
 else
   select * into root from public.character_concerns where id=p_root and action='open'
     and project_id=p_project and character_id=p_character and withdrawn_at is null for update;
   if not found then raise exception 'Concern changed'; end if;
   select * into prev from public.character_concerns where root_id=p_root and withdrawn_at is null
     order by seq desc limit 1;
   if prev.id is distinct from p_previous or prev.day>p_day then raise exception 'Concern changed'; end if;
   if p_action='withdraw' then
     update public.character_concerns set withdrawn_at=now(),withdrawn_by=uid,withdrawal_reason=reason
       where id=prev.id;
     return prev.id;
   end if;
   current_level:=greatest(0,prev.intensity-root.fade*(p_day-prev.day));
   if (prev.action='resolve')<>(p_action='reopen') or
      (p_action='reinforce' and p_intensity<=current_level) or
      (p_action='counter' and p_intensity>=current_level) or
      (p_action='resolve' and p_intensity<>0) or
      (p_action='reopen' and p_intensity<1) then raise exception 'Invalid change'; end if;
   if p_event is null and exists(select from public.character_concerns where root_id=p_root
      and withdrawn_at is null and event_id is null and lower(note)=lower(reason)
      and action in ('open','reinforce','counter') and p_action in ('reinforce','counter')) then
     raise exception 'Repeated evidence';
   end if;
 end if;
 if p_event is not null then
   select coalesce(v.data->>'title','Approved event'),e.approved_version,e.day into event_label,event_v,event_d
     from public.sim_events e join public.sim_event_versions v on v.event_id=e.id and v.version=e.approved_version
     join public.sim_state_changes c on c.event_id=e.id and c.event_version=e.approved_version
     where e.id=p_event and e.project_id=p_project and v.project_id=p_project and c.project_id=p_project
       and e.status='approved' and e.day<=p_day and c.character_id=p_character and c.kind='event'
       and c.day=e.day for share of e;
   if not found then raise exception 'Event unavailable'; end if;
 end if;
 insert into public.character_concerns(id,project_id,character_id,root_id,day,action,intensity,note,
   event_id,event_version,event_title,event_day,kind,title,settle_when,fade,stake_id,use_in_room,approved_by)
 values(new_id,p_project,p_character,coalesce(p_root,new_id),p_day,p_action,p_intensity,reason,
   p_event,event_v,event_label,event_d,case when p_action='open' then p_kind end,
   case when p_action='open' then btrim(regexp_replace(p_title,'[[:space:]]+',' ','g')) end,
   case when p_action='open' then btrim(regexp_replace(p_settle_when,'[[:space:]]+',' ','g')) end,
   case when p_action='open' then p_fade end,case when p_action='open' then p_stake end,
   p_action='open' and p_use_in_room,uid);
 return new_id;
end $$;
revoke all on function public.concern_approve(uuid,uuid,integer,text,text,integer,uuid,uuid,uuid,text,text,text,integer,uuid,boolean) from public,anon;
grant execute on function public.concern_approve(uuid,uuid,integer,text,text,integer,uuid,uuid,uuid,text,text,text,integer,uuid,boolean) to authenticated;
commit;
