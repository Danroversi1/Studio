-- STUDIO — the Ticker: Kalshi as a second prediction-market source, beside Polymarket.
-- A Kalshi number is a 'market' like a Polymarket one; its ref is the market ticker.
begin;

alter table public.ticker_series drop constraint if exists ticker_series_adapter_check;
alter table public.ticker_series add constraint ticker_series_adapter_check check (adapter in ('polymarket', 'kalshi', 'pypi', 'npm', 'hn'));

create or replace function public.ticker_series_add(p_project uuid, p_kind text, p_adapter text, p_ref text, p_label text, p_unit text,
  p_source_name text, p_source_url text, p_meta jsonb default '{}'::jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_id uuid;
begin
  v_uid := public.studio_require(p_project, 3, 'edit the ticker');
  if p_kind not in ('market', 'signal') or p_adapter not in ('polymarket', 'kalshi', 'pypi', 'npm', 'hn') or p_unit not in ('%', 'count')
     or (p_kind = 'market') <> (p_adapter in ('polymarket', 'kalshi')) or length(trim(coalesce(p_ref, ''))) = 0 or length(trim(coalesce(p_label, ''))) < 2 then
    raise exception 'That number can''t be added.' using errcode = '22023';
  end if;
  if exists (select 1 from public.ticker_series where project_id = p_project and adapter = p_adapter and ref = trim(p_ref) and archived_at is null) then
    raise exception 'That number is already on the board.' using errcode = 'PT409';
  end if;
  if (select count(*) from public.ticker_series where project_id = p_project and archived_at is null) >= 40 then
    raise exception 'A board holds 40 numbers at most. Remove one first.' using errcode = '22023';
  end if;
  insert into public.ticker_series (project_id, kind, adapter, ref, label, unit, source_name, source_url, meta, created_by)
  values (p_project, p_kind, p_adapter, left(trim(p_ref), 200), left(trim(p_label), 240), p_unit, left(trim(p_source_name), 80),
          nullif(left(trim(coalesce(p_source_url, '')), 500), ''), coalesce(p_meta, '{}'::jsonb), v_uid)
  returning id into v_id;
  return v_id;
end $$;

commit;
