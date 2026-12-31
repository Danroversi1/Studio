"""Run both independent copies of the predeclared 200-world measurement. No saved lives."""
from __future__ import annotations

import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve()
TRAINING = Path(sys.argv[1]).resolve()
N, TEACHERS, DAYS = 200, 875002, 7


def check(flag, reason):
    if not flag:
        raise RuntimeError(reason)


def seed(label,i):
    return int(hashlib.sha256(f'night-reach-v1/{label}/{i}'.encode()).hexdigest()[:16],16)


def draw(label,i,high):
    return int(np.random.default_rng(seed(label,i)).integers(high))


def rate(n,total):
    z = 1.959963984540054
    p = n/total
    center = (p+z*z/(2*total))/(1+z*z/total)
    half = z*math.sqrt(p*(1-p)/total+z*z/(4*total**2))/(1+z*z/total)
    return dict(count=int(n),total=total,pct=round(100*p,3),
                wilson95_pct=[round(100*x,3) for x in (center-half,center+half)])


def week(w, start, params, change=None):
    """One request per requester per day at most. No event IDs or private signals in the key."""
    state, minds, prior = start
    initial = state['day']
    if change is not None:
        index, day, hours = change
        free = w['free'].copy()
        free[:,index,initial+day-1] = hours
        w = dict(w,free=free)
    records, work, beliefs, answers, seen = [],[],[],[],[]
    for t in range(initial,initial+DAYS):
        out = z.live(w,params,state,minds,['learning']*6,t+1,prior,changed=z.notes)
        state, minds = out['state'],out['minds']
        seen.extend(out['seen'])
        answers.append(out['answers'])
        work.append(np.concatenate([v.reshape(N,6,-1) for k,v in sorted(state.items()) if k!='day'],axis=2))
        beliefs.append(np.concatenate([v.reshape(N,6,-1) for v in minds],axis=2))
        # -1 = no request. Otherwise 3 * recipient index + response code.
        table = np.full((N,6),-1,dtype=int)
        for day,r,i,k,c,y in out['answers']:
            other = z.ties(params['cast'])[0][i,k]
            check(t==day and table[r,i]==-1 and 0<=other<6 and 0<=y<=2, 'invalid request')
            table[r,i]=3*other+y
        records.append(table)
    full = dict(answers=np.concatenate(answers),minds=minds,seen=seen)
    check(z.unwitnessed(full,start,params['cast'])==0,'belief leak')
    check(z.hours_twice(w,full,params['cast'])==0,'double hour')
    return dict(log=np.stack(records,axis=1),work=np.stack(work,axis=1),
                beliefs=np.stack(beliefs,axis=1),raw=full)


def compare(a,b,i,at,initial):
    check(z.too_early(a['raw'],b['raw'],initial,'leads',i)==0, 'premature change')
    for key in ('log','work','beliefs'):
        check(np.array_equal(a[key][:,:at-1],b[key][:,:at-1]),'pre-change divergence')
    delta=a['log']!=b['log']
    who=np.any(delta,axis=1)
    beyond=np.zeros(N,dtype=bool)
    for r,d,asker in zip(*np.nonzero(delta)):
        for arm in (a,b):
            recipient=arm['log'][r,d,asker]//3
            if recipient>=0:
                who[r,recipient]=True
                if asker!=i and recipient!=i:
                    beyond[r]=True
    requests=np.any(a['log']//3 != b['log']//3,axis=(1,2))
    wm=np.any(a['work']!=b['work'],axis=-1)
    bm=np.any(a['beliefs']!=b['beliefs'],axis=-1)
    inside=(wm|bm).any(axis=1)
    touched=inside.copy()
    touched[:,i]=False
    rows=[]
    for r in range(N):
        days=np.flatnonzero(delta[r].any(axis=1))+1
        rows.append(dict(first=int(days[0]) if days.size else 0, later=int((days>at).any()),
            visible=int(who[r].sum()),request=int(requests[r]),indirect=int(beyond[r]),
            saved=int(inside[r].sum()),others=int(touched[r].sum()),
            final=int((wm|bm)[r,-1].sum()),belief=int(bm[r].any(axis=0).sum()),
            asked=int((a['log'][r,at-1]//3==i).any())))
    return rows


def summarize(rows):
    n=len(rows)
    def count(f):
        return rate(sum(int(f(row)) for row in rows),n)
    def dist(field):
        return [sum(r[field]==v for r in rows) for v in range(7)]
    def mean(field):
        return round(sum(r[field] for r in rows)/n,4)
    return dict(visible=count(lambda r:r['visible']>0),
                first_day_counts=[sum(r['first']==x for r in rows) for x in range(8)],
                any_later=count(lambda r:r['later']),request_added_removed_or_redirected=count(lambda r:r['request']),
                other_to_other=count(lambda r:r['indirect']),three_plus=count(lambda r:r['visible']>=3),
                participants_0_to_6=dist('visible'),mean_participants=mean('visible'),
                saved_0_to_6=dist('saved'),mean_saved=mean('saved'),final_0_to_6=dist('final'),
                belief_0_to_6=dist('belief'),others_saved=count(lambda r:r['others']>0),
                only_internal=count(lambda r:r['saved']>0 and not r['visible']),
                intervention_day_received_request=count(lambda r:r['asked']))


def measure():
    ids=[seed('world',i) for i in range(N)]
    check(len(set(ids))==N,'world collision')
    target=[draw('target',i,6) for i in range(N)]
    bits=np.array([draw('direction',i,2) for i in range(N)])
    params=dict(z.OURS)
    check(params['cast']=='leads' and params['stretches']*params['past']==360,'settings changed')
    w,*start=z.ready(ids,params,TEACHERS)
    day=start[0]['day']
    ref=week(w,start,params)
    same=week(w,start,params,(0,1,w['free'][:,0,day]))
    check(all(np.array_equal(ref[k],same[k]) for k in ('log','work','beliefs')),'identity')
    group={}
    for i,name in enumerate(z.LEADS):
        hours=w['free'][:,i,day]
        move=np.where(hours==0,1,np.where(hours==2,-1,2*bits-1))
        mod=week(w,start,params,(i,1,hours+move))
        group[name]=compare(ref,mod,i,1,day)
        for r in range(N):
            group[name][r].update(target=name,from_hours=int(hours[r]),delta=int(move[r]))
    random=[group[z.LEADS[t]][r] for r,t in enumerate(target)]
    forced=compare(week(w,start,params,(0,3,0)),week(w,start,params,(0,3,2)),0,3,day)
    pairs=np.array([[int(row['visible']>0) for row in group[name]] for name in z.LEADS])
    diff=pairs[0]-pairs[1:].mean(0)
    boot=np.random.default_rng(seed('bootstrap',0)).choice(diff,size=(10000,N)).mean(1)
    return dict(worlds=N,teacher_group=TEACHERS,primary=summarize(random),
        matched={name:summarize(rows) for name,rows in group.items()},
        johnny_minus_others_pp=round(float(100*diff.mean()),4),
        paired95_pp=np.round(100*np.quantile(boot,[.025,.975]),4).tolist(),
        exact_johnny_d3=summarize(forced),
        target_counts={name:target.count(i) for i,name in enumerate(z.LEADS)},
        plus_one=sum(r['delta']==1 for r in random),
        controls=dict(identity=True,unwitnessed=0,double_hours=0,premature_changes=0,pre_intervention=0))


def repeat():
    for row in (HERE.parents[1]/'upstream.sha256').read_text().splitlines():
        want,path=row.split()
        check(hashlib.sha256((TRAINING/path).read_bytes()).hexdigest()==want,path+' changed')
    env=dict(os.environ,OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='1',MKL_NUM_THREADS='1',
             VECLIB_MAXIMUM_THREADS='1',PYTHONDONTWRITEBYTECODE='1')
    out=[]
    for i in range(2):
        out.append(subprocess.check_output([sys.executable,str(HERE),str(TRAINING),'--worker'],env=env))
        print('Cold copy',i+1,hashlib.sha256(out[-1]).hexdigest(),file=sys.stderr,flush=True)
    check(out[0]==out[1],'cold copies differ')
    print(json.dumps(dict(json.loads(out[0]),cold_copies=2,
                          result_sha256=hashlib.sha256(out[0]).hexdigest()),sort_keys=True,indent=2))


if __name__=='__main__':
    if sys.argv[2:]==['--worker']:
        sys.path.insert(0,str(TRAINING))
        import numpy as np
        from sims import six_leads as z
        print(json.dumps(measure(),sort_keys=True,separators=(',',':')))
    else:
        repeat()
