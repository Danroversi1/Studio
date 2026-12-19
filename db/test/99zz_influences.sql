-- Market influences across the cast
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
select tests.put('a', public.create_entity(tests.v('film'),'character','A','{"summary":"x"}'));
select tests.put('value', public.room_record(tests.v('film'),tests.v('a'),1,'Commitment','Be open','{"weight":80}',null,null));
select tests.put('stake',public.room_record(tests.v('film'),tests.v('a'),1,'Stake','Trials restart','{"weight":-30}',tests.v('value'),null));
select tests.put('series',public.ticker_series_add(tests.v('film'),'market','kalshi','TRIAL','Trials restart?','%','Kalshi',null,'{"ends":"2030"}'));
select tests.put('other',public.create_project('Another film','x'));
select tests.put('foreign',public.ticker_series_add(tests.v('other'),'market','kalshi','TRIAL','Trials restart?','%','Kalshi',null,'{"ends":"2030"}'));
select tests.put('root',public.concern_approve(tests.v('film'),tests.v('a'),1,'open','Origin',60,p_kind=>'Fear',p_title=>'Safety',p_settle_when=>'Audit',p_fade=>2));
select tests.throws(format($q$select public.concern_influence_set(%L,%L,%L,%L,1,%L,null,'raise','Risk','Trials restart?','2030')$q$,tests.v('film'),tests.v('a'),tests.v('root'),tests.v('root'),tests.v('foreign')),'P0001','another film');
select tests.throws(format($q$select public.concern_influence_set(%L,%L,%L,%L,1,%L,null,'raise','Risk','Trials restart?','2031')$q$,tests.v('film'),tests.v('a'),tests.v('root'),tests.v('root'),tests.v('series')),'P0001','changed deadline');
select tests.put('link',public.concern_influence_set(tests.v('film'),tests.v('a'),tests.v('root'),tests.v('root'),1,tests.v('series'),null,'raise','Risk','Trials restart?','2030'));
select tests.ok((select count(*)=1 from public.character_concerns where root_id=tests.v('root')),'link alone leaves intensity unchanged');
select tests.put('next',public.concern_influence_set(tests.v('film'),tests.v('a'),tests.v('root'),tests.v('root'),1,tests.v('series'),tests.v('link'),'lower','Protection','Trials restart?','2030'));
select tests.ok(exists(select from public.concern_influences where id=tests.v('link') and ended_day=1),'replacement retains history');
select tests.throws(format($q$select public.concern_influence_set(%L,%L,%L,%L,1,%L,%L,'remove','','','')$q$,tests.v('film'),tests.v('a'),tests.v('root'),tests.v('root'),tests.v('series'),tests.v('link')),'P0001','stale unlink');
select public.concern_influence_set(tests.v('film'),tests.v('a'),tests.v('root'),tests.v('root'),1,tests.v('series'),tests.v('next'),'remove','','','');
select tests.ok(not exists(select from public.concern_influences where root_id=tests.v('root') and ended_day is null),'removed');
select tests.put('rise',public.concern_approve(tests.v('film'),tests.v('a'),1,'reinforce','[market:'||tests.v('series')||':2026-11-20] First',70,tests.v('root'),tests.v('root')));
select tests.throws(format($q$select public.concern_approve(%L,%L,1,'counter','[market:%s:2026-11-20] Different words',50,%L,%L)$q$,tests.v('film'),tests.v('a'),tests.v('series'),tests.v('root'),tests.v('rise')),'23505','repeated market/date with different text');
select public.concern_approve(tests.v('film'),tests.v('a'),1,'withdraw','Correction',0,tests.v('root'),tests.v('rise'));
select public.concern_approve(tests.v('film'),tests.v('a'),1,'counter','[market:'||tests.v('series')||':2026-11-20] Different words',50,tests.v('root'),tests.v('root'));
:as_owner
insert into public.project_members(project_id,user_id,project_role,access_level,accepted_at)
values(tests.v('film'),tests.v('committer'),'collaborator','commit',now());
select tests.claims('committer');
set role authenticated;
select tests.ok(not exists(select from public.concern_influences),'private');
select tests.throws(format($q$select public.concern_influence_set(%L,%L,%L,%L,1,%L,null,'raise','Risk','Trials restart?','2030')$q$,tests.v('film'),tests.v('a'),tests.v('root'),tests.v('root'),tests.v('series')),'42501','non-director blocked');
:as_owner
select n,label from tests.results where not passed;
do $$ begin if exists(select from tests.results where not passed) then raise exception 'Influence tests failed'; end if; end $$;
