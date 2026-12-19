-- An observer's interpretation is dated separately from the concern entry it recalls.
-- It is never a fact about the partner, an edit to the source or a change to a score.
begin;
create table public.character_perspectives (
 id uuid primary key default gen_random_uuid(),
 seq bigint generated always as identity unique,
 project_id uuid not null references public.projects on delete cascade,
 character_id uuid not null references public.entities on delete cascade,
 partner_id uuid references public.entities on delete cascade,
 source_id uuid not null references public.character_concerns(id) on delete cascade,
 previous_id uuid references public.character_perspectives(id) on delete cascade,
 day integer not null check (day>0),
 interpretation text not null check (length(btrim(interpretation)) between 1 and 500),
 expectation text check (expectation in ('ask for evidence','press for a decision','ask for help','hold back')),
 use_in_room boolean not null default false,
 created_by uuid not null,
 created_at timestamptz not null default now(),
 withdrawn_at timestamptz,
 withdrawal_reason text check (length(btrim(withdrawal_reason)) between 1 and 500),
 withdrawn_by uuid,
 check (partner_id is distinct from character_id),
 check ((partner_id is null)=(expectation is null)),
 check (num_nonnulls(withdrawn_at,withdrawal_reason,withdrawn_by) in (0,3))
);
create index perspectives_history on public.character_perspectives(project_id,character_id,day,seq);
create index perspectives_source on public.character_perspectives(source_id,seq desc);
create index perspectives_partner on public.character_perspectives(partner_id) where partner_id is not null;
-- One active chain per source. Withdrawing its tail allows a corrected successor.
create unique index perspectives_opening on public.character_perspectives(source_id)
 where previous_id is null and withdrawn_at is null;
create unique index perspectives_successor on public.character_perspectives(previous_id)
 where previous_id is not null and withdrawn_at is null;
alter table public.character_perspectives enable row level security;
revoke all on public.character_perspectives from public,anon,authenticated,service_role;
revoke all on sequence public.character_perspectives_seq_seq from public,anon,authenticated,service_role;
grant select on public.character_perspectives to authenticated;
create policy perspective_director_read on public.character_perspectives for select to authenticated
 using (public.studio_level(project_id)>=4 and
   (public.my_project_capabilities(project_id)->>'can_approve_canonical')::boolean);

create function public.perspective_record(
 p_project uuid,p_character uuid,p_source uuid,p_partner uuid,p_day integer,p_previous uuid,
 p_interpretation text,p_expectation text,p_use_in_room boolean
) returns uuid language plpgsql security definer set search_path='' as $$
declare
 uid uuid; new_id uuid; prev public.character_perspectives;
 reading text:=btrim(regexp_replace(p_interpretation,'[[:space:]]+',' ','g'));
 prediction text:=btrim(regexp_replace(p_expectation,'[[:space:]]+',' ','g'));
begin
 uid:=public.studio_require(p_project,4,'record a perspective');
 if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
   raise exception 'Director required' using errcode='42501';
 end if;
 -- Take the clock before checking the chain, also serializing with concern withdrawals
 -- and the day closer. This covers the first save, when no predecessor exists to lock.
 perform public.sim_settings_row(p_project);
 perform 1 from public.sim_settings where project_id=p_project for update;
 if p_day is distinct from public.timeline_world_day(p_project) then raise exception 'Day changed'; end if;
 perform 1 from public.entities where project_id=p_project and id=p_character and kind='character'
   and archived_at is null and status<>'archived' for share;
 if not found then raise exception 'Character unavailable'; end if;
 if p_partner is not null then
   perform 1 from public.entities where project_id=p_project and id=p_partner and id<>p_character
     and kind='character' and archived_at is null and status<>'archived' for share;
   if not found then raise exception 'Partner unavailable'; end if;
 end if;
 if reading is null or length(reading) not between 1 and 500 then raise exception 'Check interpretation'; end if;
 if (p_partner is null)<>(prediction is null) or prediction not in
    ('ask for evidence','press for a decision','ask for help','hold back') then
   raise exception 'Check expectation';
 end if;
 -- Resolved concerns can still be remembered. Withdrawn entries cannot.
 perform 1 from public.character_concerns c join public.character_concerns r on r.id=c.root_id
   where c.id=p_source and c.project_id=p_project and c.character_id=p_character
     and r.project_id=p_project and r.character_id=p_character and r.action='open'
     and c.withdrawn_at is null and r.withdrawn_at is null and r.day<=c.day and c.day<=p_day
   for share of c,r;
 if not found then raise exception 'Source unavailable'; end if;
 select * into prev from public.character_perspectives
   where source_id=p_source and withdrawn_at is null order by seq desc limit 1 for update;
 if prev.id is distinct from p_previous or prev.day>p_day or
    (prev.id is not null and (prev.partner_id is distinct from p_partner or
      prev.character_id<>p_character or prev.project_id<>p_project)) then
   raise exception 'Perspective changed';
 end if;
 insert into public.character_perspectives(project_id,character_id,source_id,partner_id,day,previous_id,
   interpretation,expectation,use_in_room,created_by)
 values(p_project,p_character,p_source,p_partner,p_day,p_previous,reading,prediction,coalesce(p_use_in_room,false),uid)
 returning id into new_id;
 return new_id;
end $$;

create function public.perspective_withdraw(
 p_project uuid,p_character uuid,p_entry uuid,p_day integer,p_reason text
) returns uuid language plpgsql security definer set search_path='' as $$
declare
 uid uuid; latest public.character_perspectives;
 reason text:=btrim(regexp_replace(p_reason,'[[:space:]]+',' ','g'));
begin
 uid:=public.studio_require(p_project,4,'withdraw a perspective');
 if (public.my_project_capabilities(p_project)->>'can_approve_canonical')::boolean is not true then
   raise exception 'Director required' using errcode='42501';
 end if;
 perform public.sim_settings_row(p_project);
 perform 1 from public.sim_settings where project_id=p_project for update;
 if p_day is distinct from public.timeline_world_day(p_project) then raise exception 'Day changed'; end if;
 perform 1 from public.entities where project_id=p_project and id=p_character and kind='character'
   and archived_at is null and status<>'archived' for share;
 if not found then raise exception 'Character unavailable'; end if;
 if reason is null or length(reason) not between 1 and 500 then raise exception 'Explain the withdrawal'; end if;
 select * into latest from public.character_perspectives
   where project_id=p_project and character_id=p_character and withdrawn_at is null and source_id=(
     select source_id from public.character_perspectives where id=p_entry and project_id=p_project
       and character_id=p_character and withdrawn_at is null)
   order by seq desc limit 1 for update;
 if not found or latest.id<>p_entry or latest.day>p_day then raise exception 'Perspective changed'; end if;
 perform 1 from public.character_concerns c join public.character_concerns r on r.id=c.root_id
   where c.id=latest.source_id and c.project_id=p_project and c.character_id=p_character
     and r.project_id=p_project and r.character_id=p_character and r.action='open'
     and c.withdrawn_at is null and r.withdrawn_at is null and r.day<=c.day and c.day<=p_day
   for share of c,r;
 if not found then raise exception 'Source unavailable'; end if;
 update public.character_perspectives set withdrawn_at=now(),withdrawn_by=uid,withdrawal_reason=reason
   where id=latest.id;
 return latest.id;
end $$;
revoke all on function public.perspective_record(uuid,uuid,uuid,uuid,integer,uuid,text,text,boolean) from public,anon,service_role;
revoke all on function public.perspective_withdraw(uuid,uuid,uuid,integer,text) from public,anon,service_role;
grant execute on function public.perspective_record(uuid,uuid,uuid,uuid,integer,uuid,text,text,boolean) to authenticated;
grant execute on function public.perspective_withdraw(uuid,uuid,uuid,integer,text) to authenticated;
commit;
