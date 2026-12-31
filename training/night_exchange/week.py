"""Executable proof on private scratch. Invoke via run.py with the pinned training directory."""
from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

from exchange import (ENGINE, PROJECT, PRIVATE, ROOT, Reject, Studio, branch_record, db, deliver,
                      digest, expected, issue, local, prepare, raw, require, run_writer, scene, stage, verify)
from fixture import compared, CAST, FIRST, GROUP, WORLD, Fixture, decode, events_for, model, np


def rejected(code, func, *a, **kw):
    try:
        func(*a, **kw)
    except Reject as e:
        require(str(e)==code,f'wanted {code}, got {e}')
    else:
        raise AssertionError(f'accepted instead of {code}')


def disconnected(func,*a,**kw):
    try:
        func(*a,**kw)
    except ConnectionError:
        return
    raise AssertionError('disconnect not exercised')


def journal(root,line,day):
    return root/'outbox'/f"{line}-{day if line=='main' else day-2}.json"


class Week:
    def __init__(self,root,fixture,kind):
        self.root,self.fixture,self.kind=root,fixture,kind
        self.stress=kind=='interrupted'
        self.studio = Studio(root)
        self.store = local(root)
        self.store.save('main',0,fixture.opening,kind='start',engine=ENGINE,why='test opening')
        self.studio.call('init',project=PROJECT,line='main',revision=1,day=0,parent=self.store.read('main')[1]['sum'])
        self.line='main'
        self.audit=[]
        self.probed=False

    def status(self):
        return self.studio.call('status')

    def issue(self,day):
        inp = issue(self.line,self.store.read(self.line)[1]['sum'],day)
        return self.studio.call('issue',input=inp)

    def reset(self):
        # No receiver process or mini delivery state survives the reconnect.
        self.store=local(self.root)
        self.studio=Studio(self.root)

    def freeze_and_save(self,inp,cut=''):
        path=prepare(self.root,inp,self.fixture.step)
        count=self.fixture.lived
        line=inp['line']
        if cut:
            run_writer(path,cut)
            online=self.studio.online
            self.reset()
            self.studio.online=online
            last=self.store.read(line)[1]['day']
            require(last==inp['day']-(cut=='rename'),'wrong crash site')
            if cut=='rename':
                require(any((self.store.root/line).glob('half-*')),'no partial night')
                require(prepare(self.root,inp,self.fixture.step)==path,'journal retry')
            self.audit.append('Writer exited at '+cut+' on '+line+' D'+str(inp['day']))
        run_writer(path)
        require(self.fixture.lived==count,'night recomputed')
        return path

    def check_bad_packets(self,p):
        # Use a dummy value, never the real private data, for receiver rejection probes.
        count=self.status()
        before=len(self.studio.requests)
        rejected('private',self.studio.call,'scene',id=p['id'],text=PRIVATE)
        require(len(self.studio.requests)==before,'escaped')
        for bad in [dict(p,thought='dummy'),dict(p,engine='different-build'),
                    dict(p,revision=99),dict(p,parent='0'*64)]:
            rejected('invalid',self.studio.call,'submit',packet=bad)
        for field in ('source','text','witnesses','result'):
            bad=copy.deepcopy(p)
            if field in ('source','text'):
                bad['brief'][0][field]+=' altered'
            elif field=='witnesses':
                bad['events'][0][field].append('ghost')
            else:
                bad['events'][0][field]='declined' if bad['events'][0][field]!='declined' else 'helped'
            rejected('invalid',self.studio.call,'submit',packet=bad)
        require(self.status()==count,'invalid accepted')
        self.probed=True
        self.audit.append('Eight invalid submissions rejected before first acceptance; private marker blocked at sender')

    def finish(self,path,lose=False):
        op,tag,p=verify(path)
        if self.stress and not self.probed and p['events']:
            self.check_bad_packets(p)
        if lose:
            disconnected(deliver,self.studio,path,lose=True)
            first=self.status()
            self.reset()
            receipt=deliver(self.studio,path)
            require(self.status()==first,'duplicate receipt')
            require(self.studio.call('submit',packet=p)==receipt,'different receipt')
            rejected('conflict',self.studio.call,'submit',packet=dict(p,night='1'*64))
            require(self.status()==first,'changed retry replaced body')
            self.audit.append('Lost acknowledgement recovered; changed retry refused')
        else:
            deliver(self.studio,path)
        if self.stress and p['day']==6:
            before=self.status()
            frozen=self.store.read(self.line)
            rejected('invalid',self.studio.call,'scene',id=p['id'],text=scene(p)+' invented explanation')
            require(self.status()==before and frozen==self.store.read(self.line),'scene rewrote state')
            self.audit.append('Bad scene refused; exact scene issued without advancing a life')
        self.studio.call('scene',id=p['id'],text=scene(p))

    def normal(self,day,cut=''):
        inp=self.issue(day)
        path=self.freeze_and_save(inp,cut)
        self.finish(path,self.stress and day==1)

    def switch(self):
        # Studio can revoke an old packet while the mini is disconnected. In this
        # fixture the director controller knows the expected *public* branch token.
        old=branch_record(self.store)
        request=dict(line='revised',revision=2,day=2,parent=expected(old),
                     fromId=verify(journal(self.root,'main',2))[2]['id'])
        if self.stress:
            frozen=self.issue(4)
            self.studio.online=False
            director=Studio(self.root)
            rejected('stale',director.call,'branch',**dict(request,fromId='0'*64))
            director.call('branch',**request)
            offline=self.freeze_and_save(frozen)
            disconnected(deliver,self.studio,offline)
            disconnected(self.issue,5)
            require(self.store.read('main')[1]['day']==4,'offline clock')
            self.reset()
            rejected('stale',deliver,self.studio,offline)
            rejected('stale',self.studio.call,'issue',input=frozen)
            require(self.status()['day']==2,'outdated parent overwrote head')
            self.audit.append('Old D4 completed offline; superseded account and reissue rejected')
        else:
            self.studio.call('branch',**request)
        path=stage(self.root,old)
        if self.stress:
            run_writer(path,'note')
            self.reset()
            try:
                self.store.check('revised')
            except db.Broken as e:
                require('nothing is noted' in str(e),'branch failure reason')
            else:
                raise AssertionError('missing initial note not detected')
            self.audit.append('Upstream branch check blocked after rename without note; recovered from exact pending journal')
        run_writer(path)
        self.line='revised'
        require(self.store.check('revised')==4,'lineage')
        require(self.store.read('revised')[1]['sum']==request['parent'],'branch token')
        if self.stress:
            p=verify(journal(self.root,'main',3))[2]
            snapshot=self.status()
            self.studio.call('branch',**request)
            require(self.studio.call('submit',packet=p)==deliver(self.studio,journal(self.root,'main',3)), 'late receipt')
            require(snapshot==self.status(),'late receipt moved active head')
            self.audit.append('Old D3 retry got its original receipt without moving the revised line')

    def absence(self):
        snapshot=self.status()
        day=self.store.read(self.line)
        inp=issue(self.line,day[1]['sum'],5)
        require(inp['events']==[],'unquiet')
        rejected('missing',prepare,self.root,None,self.fixture.step)
        bad=dict(inp,complete=False)
        bad['id']=digest({k:v for k,v in bad.items() if k!='id'})
        rejected('missing',prepare,self.root,bad,self.fixture.step)
        rejected('invalid',self.studio.call,'issue',input=bad)
        skip=issue(self.line,day[1]['sum'],6)
        rejected('day',prepare,self.root,skip,self.fixture.step)
        rejected('stale',self.studio.call,'issue',input=skip)
        require(snapshot==self.status() and day==self.store.read(self.line),'invented day')
        frozen=self.issue(5)
        changed=dict(frozen,engine='different-build')
        changed['id']=digest({k:v for k,v in changed.items() if k!='id'})
        rejected('conflict',self.studio.call,'issue',input=changed)
        rejected('input',prepare,self.root,changed,self.fixture.step)
        self.finish(self.freeze_and_save(frozen,'committed'))
        require(self.status()['day']==5,'quiet day')
        self.audit.append('Absent, incomplete, skipped and altered D5 blocked; complete quiet D5 advanced once')

    def run(self):
        start=self.fixture.lived
        self.normal(1)
        self.normal(2,'rename' if self.stress else '')
        if self.kind!='clean':
            self.normal(3)
        if self.kind!='original':
            self.switch()
            self.normal(3)
        self.normal(4)
        if self.stress:
            self.absence()
        else:
            self.normal(5)
        self.normal(6)
        self.normal(7)
        require(self.fixture.lived-start==(9 if self.stress else 7),'extra simulation')
        self.store.check('main')
        self.store.check(self.line)
        end=self.status()
        require(end['day']==7 and end['parent']==self.store.read(self.line)[1]['sum'],'receiver head')
        require(end['accepted']==end['scenes']==(8 if self.stress else 7),'receipt count')
        self.active = [p for p in end['packets'] if p['day']<=2 or p['line']==self.line]
        require([p['day'] for p in self.active]==list(range(1,8)),'active receipts')
        require((not self.stress or self.probed) and PRIVATE.encode() not in self.studio.path.read_bytes(),'privacy')
        require(PRIVATE in self.store.read(self.line)[0]['marie']['local'],'marker not present')
        return self

def confirm(w,ref):
    last,mind=decode(w.store.read(w.line)[0])
    require(compared(last,mind)==compared(ref['state'],ref['minds']),'native end')
    answers=[]
    checkpoints=[]
    for day,p in enumerate(w.active,1):
        line=p['line']
        num=day if line=='main' else day-2
        s,h=w.store.read(line,num)
        op,stamp,packet=verify(journal(w.root,line,day))
        require(h['sum']==stamp==p['night'] and packet==p and op['lives']==s,'frozen packet')
        require(p['parent']==h['came_from'][2],'parent sequence')
        a=ref['answers'][ref['answers'][:,0]==FIRST+day-1].tolist()
        require(a==op['answers'] and events_for(a,day)==p['events'],'native outcomes')
        answers.extend(a)
        for name,x in s.items():
            obs=x['observations']
            if day>=3 and name=='johnny':
                require(len(obs)==1 and obs[0]['day']==3 and obs[0]['event']['to']==[name]
                        and obs[0]['event']['hours']==(0 if line=='main' else 2),'correction')
            else:
                require(obs==[],'unwitnessed input')
        checkpoints.append(dict(day=day,line=line,night=h['sum'],input=p['id'],packet=digest(p),
                                receipt_events=len(a),state=digest(s)))
    require(answers==ref['answers'].tolist(),'ordered answers')
    return checkpoints


def run(root):
    f=Fixture(root)
    original,clean,interrupted=[Week(root/k,f,k).run() for k in ('original','clean','interrupted')]
    r=f.reference(False)
    c=f.reference(True)
    require(model.too_early(r,c,FIRST,PARAMS_CAST,0)==0,'knowledge spill')
    seen=[confirm(original,r),confirm(clean,c),confirm(interrupted,c)]
    require(seen[1]==seen[2] and clean.active==interrupted.active,'corrected path')
    require(seen[0][:2]==seen[1][:2],'prefix')
    for n in range(5):
        require(original.store.read('main',n)==interrupted.store.read('main',n),'old path')
        if n:
            require(verify(journal(original.root,'main',n))==verify(journal(interrupted.root,'main',n)),'archived packet')
    for n in range(6):
        require(clean.store.read('revised',n)==interrupted.store.read('revised',n),'new path')
    before=original.store.read('main',3)[0]
    after=clean.store.read('revised',1)[0]
    require(before['johnny']!=after['johnny'],'no correction')
    # Independent comparison of the consequences beyond the input record.
    delta=[]
    for d in range(3,8):
        x=original.store.read('main',d)[0]
        y=clean.store.read('revised',d-2)[0]
        diff=[k for k in CAST if x[k]['state']!=y[k]['state'] or x[k]['minds']!=y[k]['minds']]
        delta.append(dict(day=d,people_with_different_model_state=diff,
                          different_request_log=original.active[d-1]['events']!=clean.active[d-1]['events']))
    # Detect both a changed journal and a missing history file, in the disposable instance.
    path=journal(interrupted.root,'revised',7)
    altered=json.loads(path.read_bytes())
    altered['packet']['brief'].append({'source':'unseen','text':'historical claim'})
    fake=interrupted.root/'tamper.json'
    db._put(fake,altered)
    rejected('journal',verify,fake)
    broken=interrupted.store.root/'revised/000005/marie.json'
    broken.unlink()
    try:
        interrupted.store.check('revised')
    except db.Broken:
        pass
    else:
        raise AssertionError('undetected lost life')
    interrupted.audit.append('Changed journal and missing life rejected in final disposable fault probes')
    return dict(fixture='studio-exchange-fixture-01',engine=ENGINE,world=str(WORLD),teacher_group=GROUP,
                training_days=FIRST,opening=digest(f.opening),cast=list(CAST),
                checks={'accepted_active':len(interrupted.active),'accepted_superseded':1,
                        'retained_offline_unaccepted':1,'matched_active_character_nights':len(CAST)*len(clean.active),
                        'matched_original_character_nights':len(CAST)*4,
                        'applications':f.lived,'native_weeks_checked':2,
                        'unwitnessed_updates':0,'private_marker_in_receiver':False},
                audit=interrupted.audit,checkpoints=dict(original=seen[0],corrected=seen[1],interrupted=seen[2]),
                correction_vs_original=delta,corrected_projection=interrupted.active,
                original_projection=original.active)


PARAMS_CAST = model.OURS['cast']
if __name__=='__main__':
    with TemporaryDirectory(prefix='week-proof-') as t:
        payload=run(Path(t))
        Path(sys.argv[1]).write_text(json.dumps(payload,sort_keys=True,indent=2)+'\n')
        print('Week proof passed',digest(payload),flush=True)
