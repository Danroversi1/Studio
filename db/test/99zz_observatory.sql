-- Observatory settings and topics are private to each film’s directors.
\set ON_ERROR_STOP 1
\pset footer off
set client_min_messages = warning;
\set as_dir      'reset role; select tests.claims(''dir'');      set role authenticated;'
\set as_outsider 'reset role; select tests.claims(''outsider''); set role authenticated;'
\set as_service  'reset role; select set_config(''request.jwt.claims'', '''', false); set role service_role;'
\set as_owner    'reset role;'

:as_owner
delete from tests.results;

:as_dir
select tests.put('film', public.create_project('Rehearsal', 'x'));
select tests.put('other', public.create_project('Other film','x'));
select tests.put('series',public.ticker_series_add(tests.v('film'),'market','kalshi','TRIAL','Trial?','%','Kalshi',null,'{"ends":"2030"}'));
select tests.put('foreign',public.ticker_series_add(tests.v('other'),'market','kalshi','TRIAL','Trial?','%','Kalshi',null,'{"ends":"2030"}'));
select tests.ok(public.observatory_save(tests.v('film'),0,array['race'])=1,'enable one exercise');
select tests.throws(format($q$select public.observatory_save(%L,0,'{}')$q$,tests.v('film')),'P0001','reject stale config');
select tests.throws(format($q$select public.observatory_save(%L,1,'{bad}')$q$,tests.v('film')),'P0001','reject unknown theme');
select tests.throws(format($q$select public.observatory_save(%L,1,null,%L,'claim','Trial?','2030')$q$,tests.v('film'),tests.v('foreign')),'P0001','foreign market blocked');
select tests.throws(format($q$select public.observatory_save(%L,1,null,%L,'claim','Trial?','2031')$q$,tests.v('film'),tests.v('series')),'P0001','reject changed terms');
select tests.throws(format($q$select public.observatory_save(%L,1,null,%L,'bad','Trial?','2030')$q$,tests.v('film'),tests.v('series')),'23514','invalid topic');
select tests.ok(public.observatory_save(tests.v('film'),1,null,tests.v('series'),'claim','Trial?','2030')=2,'save topic');
select tests.ok(exists(select from public.observatory_topics where series_id=tests.v('series') and topic='claim'),'read saved topic');
select tests.ok(not exists(select from public.observatory_settings where project_id=tests.v('other')),'other film unaffected');
:as_owner
insert into public.project_members(project_id,user_id,project_role,access_level,accepted_at)
values(tests.v('film'),tests.v('committer'),'collaborator','commit',now());
select tests.claims('committer');
set role authenticated;
select tests.ok(not exists(select from public.observatory_settings) and not exists(select from public.observatory_topics),'director preferences private');
select tests.throws(format($q$select public.observatory_save(%L,2,'{}')$q$,tests.v('film')),'42501','collaborator cannot configure');
:as_outsider
select tests.throws(format($q$select public.observatory_save(%L,2,'{}')$q$,tests.v('film')),'PT404','outsider blocked');
:as_dir
select tests.ok(public.observatory_save(tests.v('film'),2,null,tests.v('series'),'auto','Trial?','2030')=3,'reset topic');
select tests.ok(not exists(select from public.observatory_topics where series_id=tests.v('series')),'override removed');
select tests.ok(public.observatory_save(tests.v('film'),3,'{}')=4,'disable all');
select tests.throws(format($q$select public.observatory_save(%L,4,null,%L,'claim','Trial?','2030')$q$,tests.v('film'),tests.v('series')),'P0001','disabled blocks writes');
:as_owner
select n,label from tests.results where not passed;
do $$ begin if exists(select from tests.results where not passed) then raise exception 'Observatory tests failed'; end if; end $$;
