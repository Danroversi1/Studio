"""Real, pinned training code. One artificial week. All state stays local."""
from __future__ import annotations
import hashlib
import json
from pathlib import Path
import numpy as np
from sims import six_leads as model
from exchange import PRIVATE, require, digest

CAST = model.LEADS
PARAMS = dict(model.OURS)
FIRST = PARAMS['stretches'] * PARAMS['past']
WORLD = int(hashlib.sha256(b'studio-exchange-fixture-01').hexdigest()[:16],16)
GROUP = 875001
WAYS = ['learning']*6


def encode(state, minds, past=None, inp=None):
    # Store each character's row of private simulator state independently.
    saved = {}
    for i,name in enumerate(CAST):
        observations = [] if past is None else past[name]['observations'].copy()
        if inp:
            observations.extend(dict(day=inp['day'],event=e) for e in inp['events'] if name in e['to'])
        saved[name] = dict(state={k:v[:,i].tolist() for k,v in state.items() if k!='day'},
                           day=state['day'], minds=[x[:,i].tolist() for x in minds],
                           observations=observations)
        if name=='marie':
            saved[name]['local'] = PRIVATE if past is None else past[name]['local']
    return saved


def decode(saved):
    ordered = [saved[a] for a in CAST]
    day = ordered[0]['day']
    require(all(s['day']==day for s in ordered),'mixed days')
    s = {k:np.stack([p['state'][k] for p in ordered],axis=1) for k in ordered[0]['state']}
    return dict(s,day=day),tuple(np.stack([p['minds'][j] for p in ordered],axis=1) for j in range(2))


def events_for(log, day):
    reach = model.ties(PARAMS['cast'])[0]
    events = []
    for d, world, i, slot, cue, y in log:
        require(d==FIRST+day-1 and world==0, 'row')
        a, other = CAST[i], CAST[reach[i,slot]]
        events.append(dict(id=f'd{day}-{len(events)+1}',actor=a,other=other,
                           result=['declined','helped','unavailable'][y],witnesses=[a,other]))
    return events


class Fixture:
    def __init__(self, root:Path):
        self.file = root/'world.npz'
        w,state,minds,people = model.ready([WORLD],PARAMS,GROUP)
        np.savez(self.file,**w,**{'group_'+k:v for k,v in people.items()})
        self.opening = encode(state,minds)
        self.native_start = (state,minds,people)
        require(compared(state,minds)==compared(*decode(self.opening)),'initial codec')
        self.lived = 0

    def frozen(self):
        with np.load(self.file,allow_pickle=False) as f:
            w = {k:f[k] for k in f if not k.startswith('group_')}
            people = {k[6:]:f[k] for k in f if k.startswith('group_')}
        return w,people

    def step(self, lives, inp):
        w,people = self.frozen()
        state,minds = decode(lives)
        t = state['day']
        require(t==FIRST+inp['day']-1,'clock')
        for event in inp['events']:
            require(event['type']=='hours' and event['to']==['johnny'],'witness')
            w['free'][0,0,t] = event['hours']
        out = model.live(w,PARAMS,state,minds,WAYS,t+1,people)
        require(model.unwitnessed(out,(state,minds,people),PARAMS['cast'])==0, 'unwitnessed')
        require(model.hours_twice(w,out,PARAMS['cast'])==0,'double hour')
        self.lived += 1
        result = encode(out['state'],out['minds'],lives,inp)
        require(compared(out['state'],out['minds'])==compared(*decode(result)),'night codec')
        return result,events_for(out['answers'],inp['day']),out['answers'].tolist()

    def reference(self, revised):
        w,_ = self.frozen()
        state,minds,people = self.native_start
        w['free'][0,0,FIRST+2] = 2 if revised else 0
        out = model.live(w,PARAMS,state,minds,WAYS,FIRST+7,people,changed=model.notes)
        require(model.unwitnessed(out,self.native_start,PARAMS['cast'])==0,'native witnesses')
        require(model.hours_twice(w,out,PARAMS['cast'])==0,'native hours')
        return out

def compared(state,minds):
    # The PR's saved() preserves dict insertion order. Lives writes sorted keys.
    # Normalize only JSON object key order, never round floats, reorder lists or drop fields.
    from exchange import raw
    return raw(json.loads(model.saved(state,minds)))
