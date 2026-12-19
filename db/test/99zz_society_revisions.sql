-- Local regression tests for public survey history. All fixtures roll back.
\set ON_ERROR_STOP 1
reset role;
begin;
delete from tests.results;
insert into public.society_sources(id,label) values ('rev_a','Survey A'),('rev_b','Survey B');

-- Exercise the same upsert as refreshSociety, including a late response from an older job.
set local role service_role;
do $$
declare r record;
begin
  for r in select * from (values
    (1,10,'rev_a'), (2,10,'rev_a'), (3,13,'rev_a'), (4,10,'rev_a'),
    (5,10,'rev_b'), (4,99,'rev_a')
  ) as input(day_no,reading,publisher)
  loop
    insert into public.society_points(series,period,value,source_id,fetched_at)
      values('test.daily','2025-01-01',r.reading,r.publisher,
             timestamptz '2025-02-01 12:00+00' + r.day_no * interval '1 day')
    on conflict(series,period) do update set
      value=excluded.value, source_id=excluded.source_id, fetched_at=excluded.fetched_at;
  end loop;
end $$;
select tests.ok((select value=10 and source_id='rev_b' from public.society_points
  where series='test.daily' and period='2025-01-01'),'older refresh cannot replace a newer point');
select tests.ok(public.society_points_at(array['test.daily'],'2025-01-01','2025-02-28')='[]'::jsonb,
  'a caller cannot backdate the first observation with fetched_at');

reset role;
select tests.ok((select array_agg(value order by id)=array[10,13,10,10]::numeric[]
  and array_agg(source_id order by id)=array['rev_a','rev_a','rev_a','rev_b']
  and min(recorded_at)>=transaction_timestamp()
  from public.society_point_revisions where series='test.daily'),
  'skip identical upserts, preserve reversions and source changes at database time');
select tests.ok((select relrowsecurity from pg_class where oid='public.society_point_revisions'::regclass),
  'history has row-level security');
select tests.ok(not has_column_privilege('service_role','public.society_point_revisions','recorded_at','INSERT')
  and not has_table_privilege('service_role','public.society_point_revisions','UPDATE, DELETE, TRUNCATE'),
  'service cannot backdate or overwrite the history table');

-- Only this isolated owner fixture supplies historical timestamps. Test an exact tie,
-- midnight UTC, a reversal, and unrelated periods and series in the same snapshot.
insert into public.society_point_revisions(series,period,value,source_id,recorded_at) values
 ('test.archive','2025-01-01',1,'rev_a','2025-02-01 23:59:59.999999+00'),
 ('test.archive','2025-01-01',9,'rev_a','2025-02-02 00:00+00'),
 ('test.archive','2025-01-01',2,'rev_a','2025-02-02 00:00+00'),
 ('test.archive','2025-01-01',1,'rev_a','2025-02-03 12:00+00'),
 ('test.archive','2024-12-01',3,'rev_a','2025-01-05 09:00+00'),
 ('test.archive','2025-02-01',4,'rev_a','2025-02-04 09:00+00'),
 ('test.other','2025-01-01',5,'rev_a','2025-02-01 12:00+00');
set local time zone 'America/New_York';
select tests.claims('outsider');
set local role authenticated;
select tests.ok((select count(*)=4 from public.society_point_revisions where series='test.daily'),
  'signed-in readers can inspect public observations');
select tests.ok(not has_table_privilege('authenticated','public.society_point_revisions',
  'INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER'),'signed-in readers have no history write grants');
select tests.throws($q$update public.society_point_revisions set value=0 where series='test.daily'$q$,
  '42501','signed-in readers cannot edit history');

do $$
declare s text[]:=array['test.archive']; first_month date:='2025-01-01'; result jsonb;
begin
  perform tests.ok(public.society_points_at(s,first_month,'2025-01-31')='[]'::jsonb,
    'a past survey period alone does not establish availability');
  result:=public.society_points_at(s,first_month,'2025-02-01');
  perform tests.ok(jsonb_array_length(result)=1
    and result->0->>'revised'='false'
    and result->0 @> '{"series":"test.archive","period":"2025-01-01","value":1}'::jsonb
    and (result->0->>'fetched_at')::timestamptz='2025-02-01 23:59:59.999999+00'::timestamptz,
    'the first UTC day retains its original value and exact observation time');
  result:=public.society_points_at(s,first_month,'2025-02-02');
  perform tests.ok(jsonb_array_length(result)=1 and result->0->>'value'='2'
    and result->0->>'revised'='true'
    and (result->0->>'first_recorded_at')::timestamptz='2025-02-01 23:59:59.999999+00'::timestamptz,
    'the last revision wins timestamp ties');
  result:=public.society_points_at(s,first_month,'2025-02-03');
  perform tests.ok(jsonb_array_length(result)=1 and result->0->>'value'='1',
    'a return to the first value only appears from its own day');
  result:=public.society_points_at(s,first_month,'2025-02-04');
  perform tests.ok(jsonb_array_length(result)=2 and result @>
    '[{"period":"2025-01-01","value":1},{"period":"2025-02-01","value":4}]'::jsonb,
    'one version per survey month, restricted to the chosen series and period range');
end $$;

reset role;
set local role anon;
select tests.throws('select * from public.society_point_revisions','42501','anonymous history denied');
select tests.throws($q$select public.society_points_at(array['test.archive'],'2025-01-01','2025-02-01')$q$,
  '42501','anonymous survey snapshot denied');
reset role;
select n,label,detail from tests.results where not passed order by n;
do $$ begin
  if exists(select from tests.results where not passed) then raise exception 'Survey revisions FAILED'; end if;
end $$;
rollback;
