/** Isolated Studio stand-in. One JSON request on stdin and an explicit local SQLite path.
 * No network, production credentials, director approvals or access to the mini's files.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

type Fields = Record<string, any>
const actors = new Set(['johnny','marie','ilya','armand','jacques','newscaster'])
const identity = ['project','line','revision','day','parent','engine','id']
const hex = (s: unknown) => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s)
const lineName = (s: unknown) => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(s)
const canonical = (v: any): string => {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']'
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}'
  }
  return JSON.stringify(v)
}
const digest = (v: any) => createHash('sha256').update(canonical(v)).digest('hex')
function requireThat(ok: unknown, code = 'invalid'): asserts ok {
  if (!ok) throw new Error(code)
}
function exact(record: Fields, names: string[]) {
  requireThat(record && typeof record === 'object' && !Array.isArray(record)
    && Object.keys(record).length === names.length && names.every(k => Object.hasOwn(record,k)))
}
function checkHead(h: Fields) {
  requireThat(h.project === 'fixture' && lineName(h.line) && hex(h.parent)
    && Number.isSafeInteger(h.day) && h.day >= 0
    && Number.isSafeInteger(h.revision) && h.revision > 0)
}
function checkNext(h: Fields, next: Fields) {
  requireThat(next.project === h.project && next.line === h.line && next.revision === h.revision
    && next.day === h.day + 1 && next.parent === h.parent, 'stale')
}
function name(s: string, start = true) {
  return s === 'newscaster' ? (start ? 'The Newscaster' : 'the Newscaster') : s[0].toUpperCase() + s.slice(1)
}
function checkEvents(p: Fields) {
  requireThat(hex(p.night) && Array.isArray(p.events) && Array.isArray(p.brief)
    && p.brief.length === p.events.length)
  p.events.forEach((e: Fields, i: number) => {
    exact(e, ['id','actor','other','result','witnesses'])
    const {id, actor, other, result, witnesses} = e
    requireThat(id === `d${p.day}-${i+1}` && actors.has(actor) && actors.has(other) && actor !== other
      && ['helped','declined','unavailable'].includes(result)
      && Array.isArray(witnesses) && witnesses.length === 2 && witnesses[0] === actor && witnesses[1] === other)
    const b = p.brief[i]
    exact(b,['source','text'])
    const outcome = result === 'unavailable' ? 'was unavailable' : result
    requireThat(b.source === id && b.text ===
      `Day ${p.day}. ${name(actor)} asked ${name(other,false)} for help. ${name(other)} ${outcome}.`)
  })
}

function handle(db: DatabaseSync, q: Fields) {
  const get = (sql: string, ...args: (string|number)[]) => db.prepare(sql).get(...args) as Fields | undefined
  const head = get('SELECT project,line,revision,day,parent FROM control WHERE singleton=1')
  if (q.op === 'init') {
    exact(q,['op','project','line','revision','day','parent'])
    checkHead(q)
    requireThat(q.day === 0 && q.revision === 1 && q.line === 'main')
    if (head) requireThat(head.line === q.line && head.day === 0 && head.parent === q.parent, 'conflict')
    else db.prepare('INSERT INTO control VALUES(1,?,?,?,?,?)').run(q.project,q.line,q.revision,q.day,q.parent)
    return true
  }
  requireThat(head)
  switch (q.op) {
    case 'branch': {
      exact(q,['op','line','revision','day','parent','fromId'])
      checkHead({...q,project:head.project})
      requireThat(hex(q.fromId))
      const anchor = get('SELECT body FROM received WHERE id=?',q.fromId)
      requireThat(anchor,'stale')
      const old = JSON.parse(anchor.body)
      requireThat(old.project===head.project && old.day===q.day && old.line==='main' &&
        q.line==='revised' && q.day===2 && q.revision===2,'stale')
      const previous = get('SELECT body FROM branches WHERE line=?',q.line)
      if (previous) {
        requireThat(canonical(q)===previous.body,'conflict')
        return true
      }
      requireThat(old.line===head.line && old.revision===head.revision,'stale')
      requireThat(q.line !== head.line && q.line !== 'main' && q.revision > head.revision && q.day <= head.day
        && !get('SELECT id FROM issued WHERE line=?', q.line),'stale')
      db.prepare('INSERT INTO branches VALUES(?,?)').run(q.line,canonical(q))
      db.prepare('UPDATE control SET line=?,revision=?,day=?,parent=? WHERE singleton=1')
        .run(q.line,q.revision,q.day,q.parent)
      return true
    }
    case 'issue': {
      exact(q,['op','input'])
      const next = q.input
      exact(next,[...identity,'complete','events'])
      checkHead(next)
      const {id,...body} = next
      requireThat(next.complete === true && typeof next.engine === 'string' && next.engine.length > 0
        && Array.isArray(next.events) && hex(id) && digest(body) === id)
      checkNext(head,next)
      const existing = get('SELECT body FROM issued WHERE project=? AND line=? AND day=?',
        next.project,next.line,next.day)
      const frozen = canonical(next)
      if (existing) {
        requireThat(existing.body === frozen, 'conflict')
        return next
      }
      db.prepare('INSERT INTO issued VALUES(?,?,?,?,?)').run(id,next.project,next.line,next.day,frozen)
      return next
    }
    case 'submit': {
      exact(q,['op','packet'])
      const p = q.packet
      requireThat(p && hex(p.id))
      const prior = get('SELECT body,receipt FROM received WHERE id=?',p.id)
      const body = canonical(p)
      // A late retry gets its original receipt even after the director changed the active line.
      if (prior) {
        requireThat(prior.body === body,'conflict')
        return JSON.parse(prior.receipt)
      }
      exact(p,[...identity,'night','events','brief'])
      const row = get('SELECT body FROM issued WHERE id=?',p.id)
      requireThat(row)
      const issued = JSON.parse(row.body)
      requireThat(identity.every(k => p[k] === issued[k]))
      checkNext(head,p)
      checkEvents(p)
      const receipt = {id:p.id,night:p.night,digest:digest(p)}
      db.prepare('INSERT INTO received VALUES(?,?,?)').run(p.id,body,canonical(receipt))
      db.prepare('UPDATE control SET day=?,parent=? WHERE singleton=1').run(p.day,p.night)
      return receipt
    }
    case 'scene': {
      exact(q,['op','id','text'])
      requireThat(hex(q.id) && typeof q.text === 'string')
      const row = get('SELECT body FROM received WHERE id=?',q.id)
      requireThat(row)
      const packet = JSON.parse(row.body)
      requireThat(q.text === packet.brief.map((b: Fields) => b.text).join(' '))
      db.prepare('INSERT OR IGNORE INTO scenes VALUES(?,?)').run(q.id,q.text)
      return true
    }
    case 'status': {
      exact(q,['op'])
      const packets = db.prepare('SELECT body FROM received ORDER BY rowid').all().map(r => JSON.parse(String(r.body)))
      return {...head,accepted:packets.length,scenes:get('SELECT COUNT(*) n FROM scenes')!.n,packets}
    }
    default: throw new Error('invalid')
  }
}

function main() {
  const q = JSON.parse(readFileSync(0,'utf8'))
  const db = new DatabaseSync(process.argv[2])
  try {
    db.exec('PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL; BEGIN IMMEDIATE;')
    db.exec(`
      CREATE TABLE IF NOT EXISTS control(singleton INTEGER PRIMARY KEY CHECK(singleton=1),
        project TEXT,line TEXT,revision INTEGER,day INTEGER,parent TEXT);
      CREATE TABLE IF NOT EXISTS issued(id TEXT PRIMARY KEY,project TEXT,line TEXT,day INTEGER,
        body TEXT,UNIQUE(project,line,day));
      CREATE TABLE IF NOT EXISTS branches(line TEXT PRIMARY KEY,body TEXT);
      CREATE TABLE IF NOT EXISTS received(id TEXT PRIMARY KEY REFERENCES issued(id),body TEXT,receipt TEXT);
      CREATE TABLE IF NOT EXISTS scenes(id TEXT PRIMARY KEY REFERENCES received(id),text TEXT);
    `)
    const value = handle(db,q)
    db.exec('COMMIT')
    return {ok:true,value}
  } finally {
    // SQLite rolls back any uncommitted transaction on close.
    db.close()
  }
}
try {
  console.log(JSON.stringify(main()))
} catch (err) {
  const code = err instanceof Error ? err.message : ''
  console.log(JSON.stringify({ok:false,error:['conflict','stale','invalid'].includes(code) ? code : 'internal'}))
}
