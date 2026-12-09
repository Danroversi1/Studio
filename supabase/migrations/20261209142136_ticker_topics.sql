-- STUDIO — the Ticker: a film's own market categories. The topic menu for finding open
-- markets starts with Studio's list; a person can add a category of their own (a word or
-- short phrase Polymarket is searched for) and remove it again. Up to 24 per film.
begin;

alter table public.ticker_settings add column if not exists topics text[] not null default '{}';

create or replace function public.ticker_topic_set(p_project uuid, p_label text, p_on boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_label text; v_now text[];
begin
  v_uid := public.studio_require(p_project, 3, 'edit the ticker');
  v_label := btrim(regexp_replace(coalesce(p_label, ''), '\s+', ' ', 'g'));
  if v_label !~ '^[[:alnum:]][[:alnum:] .&''-]{1,29}$' or v_label !~ '[A-Za-z0-9].*[A-Za-z0-9]' then
    raise exception 'A category is a word or short phrase: 2 to 30 letters, numbers and spaces.' using errcode = '22023';
  end if;
  select coalesce(topics, '{}') into v_now from public.ticker_settings where project_id = p_project;
  v_now := coalesce(v_now, '{}');
  -- Drop it first (whatever its capitals), then add it back when it is being added.
  v_now := array(select t from unnest(v_now) with ordinality as x(t, n) where lower(t) <> lower(v_label) order by n);
  if coalesce(p_on, true) then
    if cardinality(v_now) >= 24 then raise exception 'A film can have 24 categories of its own. Remove one first.' using errcode = '22023'; end if;
    v_now := v_now || v_label;
  end if;
  insert into public.ticker_settings (project_id, topics, updated_by) values (p_project, v_now, v_uid)
  on conflict (project_id) do update set topics = excluded.topics, version = public.ticker_settings.version + 1, updated_by = v_uid, updated_at = now();
end $$;

revoke all on function public.ticker_topic_set(uuid, text, boolean) from public, anon;
grant execute on function public.ticker_topic_set(uuid, text, boolean) to authenticated, service_role;

commit;
