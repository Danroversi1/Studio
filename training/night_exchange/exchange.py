"""Mini side of an isolated contract test. Only the receiver subprocess sees the wire.
The test harness is the operator. All files written at runtime live under a temporary root.
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
from unittest.mock import patch

from trainloop import lives as db

ROOT = Path(__file__).resolve().parent
ENGINE = '620269c14924abb4c864fc10556a672c255acab0'
PROJECT = 'fixture'
PRIVATE = 'LOCAL-ONLY-4F9C3D-NEVER-EXPORT'
KEYS = ('project', 'line', 'day', 'revision', 'engine', 'parent', 'id')


def raw(obj):
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()


def digest(obj):
    return hashlib.sha256(raw(obj)).hexdigest()


def read(path):
    return json.loads(path.read_bytes())


class Reject(ValueError):
    pass


def require(condition, reason):
    if not condition:
        raise Reject(reason)


def write_once(path, obj):
    if path.exists():
        require(read(path) == obj, 'different retry')
    else:
        db._put(path, obj)


def titled(s, initial=True):
    if s == 'newscaster':
        return 'The Newscaster' if initial else 'the Newscaster'
    return s.capitalize()


def brief(day, e):
    verb = {'declined':'declined', 'helped':'helped', 'unavailable':'was unavailable'}[e['result']]
    text = (f"Day {day}. {titled(e['actor'])} asked {titled(e['other'],False)} for help. "
            f"{titled(e['other'])} {verb}.")
    return {'source':e['id'], 'text':text}


def make_packet(inp, events, night):
    return {**{k:inp[k] for k in KEYS}, 'night':night, 'events':events,
            'brief':[brief(inp['day'], e) for e in events]}


def issue(line, parent, day):
    events = [] if day != 3 else [dict(type='hours', to=['johnny'], hours=0 if line=='main' else 2)]
    item = dict(project=PROJECT, line=line, revision={'main':1, 'revised':2}[line],
                day=day, parent=parent, engine=ENGINE, complete=True, events=events)
    return dict(item, id=digest(item))


def local(root):
    return db.Lives(root/'lives', root/'notes')


def branch_record(store):
    old, at = store.read('main', 2)
    return dict(line='revised', number=0, kind='branch', lives=old, day=2, engine=at['engine'],
                why='director revision 2, correct D3 hours', origin=['main',2,at['sum']])


def prepare(root, inp, step):
    """Save a private intent before committing. Never re-simulate for a retry."""
    require(inp is not None and inp.get('complete') is True, 'missing')
    line, day = inp['line'], inp['day']
    store = local(root)
    store.check(line)
    lives, prev = store.read(line)
    require(day == prev['day']+1, 'day')
    require(inp == issue(line,prev['sum'],day), 'input')
    num = store.numbers(line)[-1]+1
    file = root/'outbox'/f'{line}-{num}.json'
    if file.exists():
        require(read(file)['op']['input']==inp, 'different retry')
        return file
    after, events, raw_answers = step(lives,inp)
    result = dict(line=line, day=day, number=num, kind='night', lives=after,
                  origin=[line, num-1, prev['sum']], engine=ENGINE, input=inp,
                  answers=raw_answers, events=events, why=digest(dict(input=inp, events=events, answers=raw_answers)))
    return stage(root,result)


def expected(op):
    # Match the PR's night envelope before the atomic rename, including the local checksums.
    head = {k:op[k] for k in ('day','kind','engine','why')}
    head.update(came_from=op['origin'], sums={k:db._sum(db._text(v)) for k,v in op['lives'].items()})
    return db._sum(db._text(head))


def stage(root, op):
    file = root/'outbox'/f"{op['line']}-{op['number']}.json"
    tag = expected(op)
    packet = make_packet(op['input'],op['events'],tag) if op['kind']=='night' else None
    data = dict(op=op, tag=tag, packet=packet)
    write_once(file,dict(data, proof=digest(data)))
    return file


def verify(path):
    data = read(path)
    proof = data.pop('proof')
    require(proof==digest(data) and data['tag']==expected(data['op']), 'journal')
    op = data['op']
    if op['kind']=='night':
        require(data['packet']==make_packet(op['input'],op['events'],data['tag']), 'packet')
    return op, data['tag'], data['packet']


def publish(path, cut=''):
    """Single writer. A missing branch note is only completed for a matching journal and exact parent."""
    op, tag, packet = verify(path)
    root = path.parents[1]
    store = local(root)
    line, n = op['line'], op['number']
    src, previous, parent = op['origin']
    require(store.read(src,previous)[1]['sum']==parent,'parent')
    note = store.notes/f'{line}.json'
    if n not in store.numbers(line):
        store.check(src)
        if op['kind']=='branch':
            require(not note.exists() and n==0, 'abandoned line')
            store.branch(src,previous,line,op['why'])
        else:
            require(store.numbers(line)[-1]+1==n, 'gap')
            store.save(line,op['day'],op['lives'],engine=op['engine'],why=op['why'],since=parent)
    require(store.numbers(line)==list(range(n+1)), 'unexpected head')
    loaded, meta = store.read(line,n)
    require(meta['sum']==tag and loaded==op['lives'],'contents')
    if not note.exists() or read(note)!=[n,tag]:
        require((n==0 and op['kind']=='branch' and not note.exists())
                or (n>0 and note.exists() and read(note)==[previous,parent]),'note')
        store.check(src)
        db._put(note,[n,tag])
    store.check(line)
    if cut=='committed':
        os._exit(71)
    return packet


def run_writer(path, cut=''):
    # A real short-lived process opens the journal; exiting here loses all its memory.
    p = subprocess.run([sys.executable, str(Path(__file__).resolve()), str(path), cut],
                       capture_output=True, text=True)
    require(p.returncode==(71 if cut else 0), f'writer exit {p.returncode} {p.stderr}')


class Studio:
    """Each RPC opens a new local pipe and a new receiver process. No HTTP, no credentials."""
    def __init__(self,root):
        self.path = root/'receiver.sqlite'
        self.requests = []
        self.online = True

    def call(self, op, **args):
        if not self.online:
            raise ConnectionError('no connection')
        request = raw(dict(op=op, **args))
        require(PRIVATE.encode() not in request, 'private')
        self.requests.append(request)
        resp = subprocess.run(['node','--no-warnings', str(ROOT/'receiver.ts'), str(self.path)],
                              input=request,capture_output=True,check=True)
        answer = json.loads(resp.stdout)
        if not answer['ok']:
            raise Reject(answer['error'])
        return answer['value']


def deliver(studio, path, lose=False):
    op, tag, packet = verify(path)
    root = path.parents[1]
    store = local(root)
    require(store.read(op['line'],op['number'])[1]['sum']==tag,'wrong night')
    receipt = dict(id=packet['id'], night=tag, digest=digest(packet))
    target = root/'receipts'/(packet['id']+'.json')
    def send(name, outgoing):
        reply = studio.call('submit',packet=outgoing)
        require(reply==receipt, 'ack')
        if lose:
            raise ConnectionError('lost acknowledgement')
        write_once(target,reply)
    # A damaged sent.json alone must not silently acknowledge a night.
    store.deliver(op['line'],op['number'],packet,send)
    require(target.exists() and read(target)==receipt,'unverified delivery')
    return receipt


def scene(packet):
    return ' '.join(s['text'] for s in packet['brief'])


if __name__=='__main__':
    file, point = Path(sys.argv[1]), sys.argv[2]
    if point in ('rename','note'):
        # Only the night folder rename / the note after publication. Do not run cleanup.
        with patch.object(db.os if point=='rename' else db, 'rename' if point=='rename' else '_put',
                          side_effect=lambda *a,**k:os._exit(71)):
            publish(file)
    else:
        publish(file,point)
