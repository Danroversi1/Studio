-- STUDIO — the Ticker takes its look from one slide of the treatment, and its tone from the
-- film's Knowledge Base.
--   * look: the slide she picked (deck, slide number and permanent ID) and the colors
--     Studio read from it in her browser. NULL = no slide chosen (the Look & Feel
--     direction, or Studio's own look, is used).
--   * kb_voice: when true, the writer of the one line also reads a few Knowledge Base
--     items for tone only (vocabulary and register; no facts are taken from them).
begin;

alter table public.ticker_settings add column if not exists look jsonb;
alter table public.ticker_settings add column if not exists kb_voice boolean not null default false;

/** Use one treatment slide as the ticker's look (p_look null clears it). */
create or replace function public.ticker_look_set(p_project uuid, p_look jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v jsonb;
begin
  v_uid := public.studio_require(p_project, 3, 'edit the ticker');
  if p_look is not null and jsonb_typeof(p_look) <> 'null' then
    if jsonb_typeof(p_look) <> 'object'
       or coalesce(p_look ->> 'file_id', '') !~ '^[A-Za-z0-9_-]{10,200}$'
       or coalesce(p_look ->> 'slide', '') !~ '^[1-9][0-9]{0,2}$'
       or (p_look ? 'slide_id' and jsonb_typeof(p_look -> 'slide_id') <> 'null' and coalesce(p_look ->> 'slide_id', '') !~ '^[A-Za-z0-9_.-]{1,100}$')
       or jsonb_typeof(p_look -> 'palette') is distinct from 'array' then
      raise exception 'That slide''s look can''t be saved.' using errcode = '22023';
    end if;
    if jsonb_array_length(p_look -> 'palette') not between 2 and 12
       or exists (select 1 from jsonb_array_elements(p_look -> 'palette') c
                   where jsonb_typeof(c) <> 'object' or coalesce(c ->> 'hex', '') !~ '^#[0-9a-fA-F]{6}$' or length(coalesce(c ->> 'label', '')) > 40) then
      raise exception 'That slide''s look can''t be saved.' using errcode = '22023';
    end if;
    if not exists (select 1 from public.research_references rr join public.research_boards b on b.id = rr.board_id
                    where b.project_id = p_project and rr.source_url like '%/presentation/d/' || (p_look ->> 'file_id') || '%') then
      raise exception 'That treatment isn''t linked to this film.' using errcode = '22023';
    end if;
    v := jsonb_build_object('file_id', p_look ->> 'file_id', 'slide', (p_look ->> 'slide')::int, 'slide_id', p_look -> 'slide_id',
      'palette', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('hex', lower(c ->> 'hex'), 'label', nullif(c ->> 'label', '')))) from jsonb_array_elements(p_look -> 'palette') c));
  end if;
  insert into public.ticker_settings (project_id, look, updated_by) values (p_project, v, v_uid)
  on conflict (project_id) do update set look = excluded.look, version = public.ticker_settings.version + 1, updated_by = v_uid, updated_at = now();
end $$;

/** Whether the writer also reads the film's Knowledge Base for tone. */
create or replace function public.ticker_kb_voice_set(p_project uuid, p_on boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid;
begin
  v_uid := public.studio_require(p_project, 3, 'edit the ticker');
  insert into public.ticker_settings (project_id, kb_voice, updated_by) values (p_project, coalesce(p_on, false), v_uid)
  on conflict (project_id) do update set kb_voice = excluded.kb_voice, version = public.ticker_settings.version + 1, updated_by = v_uid, updated_at = now();
end $$;

revoke all on function public.ticker_look_set(uuid, jsonb) from public, anon;
revoke all on function public.ticker_kb_voice_set(uuid, boolean) from public, anon;
grant execute on function public.ticker_look_set(uuid, jsonb) to authenticated, service_role;
grant execute on function public.ticker_kb_voice_set(uuid, boolean) to authenticated, service_role;

commit;
