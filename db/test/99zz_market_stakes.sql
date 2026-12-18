-- Market links are per film, restricted to directors and tied to a contract snapshot.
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
select tests.throws(format($q$select public.market_stake_link(%L,%L,%L,'yes','Trials restart?','2030',1)$q$,tests.v('film'),tests.v('foreign'),tests.v('stake')),'P0001','foreign series blocked');
select tests.throws(format($q$select public.market_stake_link(%L,%L,%L,'yes','Trials restart?','2031',1)$q$,tests.v('film'),tests.v('series'),tests.v('stake')),'P0001','stale deadline rejected');
select tests.throws(format($q$select public.market_stake_link(%L,%L,%L,'yes','Trials restart?','2030',2)$q$,tests.v('film'),tests.v('series'),tests.v('stake')),'P0001','future link rejected');
select tests.put('link',public.market_stake_link(tests.v('film'),tests.v('series'),tests.v('stake'),'yes','Trials restart?','2030',1));
select tests.ok(exists(select from public.market_stakes where id=tests.v('link')),'director sees link');
:as_owner
insert into public.project_members(project_id,user_id,project_role,access_level,accepted_at)
values(tests.v('film'),tests.v('committer'),'collaborator','commit',now());
select tests.claims('committer');
set role authenticated;
select tests.ok(not exists(select from public.market_stakes),'commit users cannot read links');
select tests.throws(format($q$select public.market_stake_unlink(%L,%L,1)$q$,tests.v('film'),tests.v('link')),'42501','commit users cannot unlink');
select tests.throws(format($q$select public.market_stake_link(%L,%L,%L,'yes','Trials restart?','2030',1)$q$,tests.v('film'),tests.v('series'),tests.v('stake')),'42501','commit users cannot link');
:as_outsider
select tests.ok(not exists(select from public.market_stakes),'links private');
:as_owner
insert into public.sim_settings(project_id,clock_day) values(tests.v('film'),1)
 on conflict(project_id) do update set clock_day=1;
:as_dir
select tests.throws(format($q$select public.market_stake_unlink(%L,%L,1)$q$,tests.v('film'),tests.v('link')),'P0001','stale unlink day rejected');
select tests.throws(format($q$select public.market_stake_link(%L,%L,%L,'no','Trials restart?','2030',2)$q$,tests.v('film'),tests.v('series'),tests.v('stake')),'23505','duplicate requires explicit replacement');
select tests.throws(format($q$select public.market_stake_link(%L,%L,%L,'invalid','Trials restart?','2030',2,%L)$q$,tests.v('film'),tests.v('series'),tests.v('stake'),tests.v('link')),'23514','invalid replacement rolls back');
select tests.ok(exists(select from public.market_stakes where id=tests.v('link') and ended_day is null),'failed replacement leaves approval intact');
select tests.put('nextlink',public.market_stake_link(tests.v('film'),tests.v('series'),tests.v('stake'),'no','Trials restart?','2030',2,tests.v('link')));
select tests.ok(exists(select from public.market_stakes where id=tests.v('link') and relation='yes' and day=1 and ended_day=2 and ended_by=auth.uid()),'previous approval retained');
select tests.throws(format($q$select public.market_stake_link(%L,%L,%L,'yes','Trials restart?','2030',2,%L)$q$,tests.v('film'),tests.v('series'),tests.v('stake'),tests.v('link')),'P0001','stale replacement rejected');
select tests.throws(format($q$select public.market_stake_unlink(%L,%L,2)$q$,tests.v('film'),tests.v('link')),'P0001','old link cannot remove replacement');
select tests.ok(exists(select from public.market_stakes where id=tests.v('nextlink') and relation='no' and ended_day is null),'new approval remains active');
select public.market_stake_unlink(tests.v('film'),tests.v('nextlink'),2);
select tests.ok((select count(*)=2 and count(ended_day)=2 from public.market_stakes where series_id=tests.v('series')),'unlink retains both approvals');
select public.room_withdraw(tests.v('film'),tests.v('a'),tests.v('stake'),'Changed');
select tests.throws(format($q$select public.market_stake_link(%L,%L,%L,'yes','Trials restart?','2030',2)$q$,tests.v('film'),tests.v('series'),tests.v('stake')),'P0001','withdrawn stake rejected');
:as_owner
select n,label from tests.results where not passed;
do $$ begin if exists(select from tests.results where not passed) then raise exception 'Market tests failed'; end if; end $$;
