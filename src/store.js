import { openStudio } from './studio.js'
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { validate, compare, run, version, ensure, fields, integer, ref, code } from './engine.js'

const canonical = (x) =>
  Array.isArray(x)
    ? x.map(canonical)
    : x && typeof x === 'object'
      ? Object.fromEntries(
          Object.keys(x)
            .sort()
            .map((k) => [k, canonical(x[k])]),
        )
      : x
export const hash = (x) =>
  createHash('sha256')
    .update(JSON.stringify(canonical(x)))
    .digest('hex')
export const defaultDB = () => resolve(process.env.PANEL_DB || '.panel-lab/panel.sqlite')

export function openStore(file = defaultDB(), readOnly = false, studioOptions = {}) {
  if (file !== ':memory:' && !readOnly) mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(file, { readOnly })
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;')
  if (!readOnly)
    db.exec(`
    CREATE TABLE IF NOT EXISTS runs(
      id TEXT PRIMARY KEY, parent TEXT REFERENCES runs(id), engine TEXT NOT NULL,
      created TEXT NOT NULL, spec TEXT NOT NULL, totals TEXT NOT NULL, digest TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS outcomes(
      run_id TEXT PRIMARY KEY REFERENCES runs(id), recorded TEXT NOT NULL, result TEXT NOT NULL
    );
  `)
  function get(id) {
    ensure(typeof id === 'string' && /^[a-f0-9]{20}$/.test(id), 'Invalid run ID')
    const r = db.prepare('SELECT * FROM runs WHERE id=?').get(id)
    ensure(r, 'Unknown run')
    const spec = JSON.parse(r.spec),
      totals = JSON.parse(r.totals)
    ensure(
      hash({ parent: r.parent, engine: r.engine, spec }).slice(0, 20) === id &&
        hash(totals) === r.digest,
      'Snapshot integrity check failed',
    )
    const score = db.prepare('SELECT result FROM outcomes WHERE run_id=?').get(id)
    return { ...r, spec, totals, calibration: score ? JSON.parse(score.result) : null }
  }
  function save(spec, parent = null) {
    validate(spec)
    if (parent !== null) {
      const prev = get(parent)
      ensure(prev.spec.study === spec.study, 'Cannot change study inside a branch')
    }
    const id = hash({ parent, engine: version, spec }).slice(0, 20)
    const totals = compare(spec)
    db.prepare('INSERT OR IGNORE INTO runs VALUES(?,?,?,?,?,?,?)').run(
      id,
      parent,
      version,
      new Date().toISOString(),
      JSON.stringify(spec),
      JSON.stringify(totals),
      hash(totals),
    )
    const result = get(id)
    ensure(result.digest === hash(totals), 'Engine changed without version bump')
    return result
  }
  function branch(id, patch) {
    const base = get(id)
    ensure(base.engine === version, 'Use original engine to branch')
    fields(
      patch,
      Object.keys(base.spec).filter((k) => k !== 'study'),
    )
    return save({ ...base.spec, ...patch }, id)
  }
  function advance(id, days) {
    const root = get(id)
    ensure(days > root.spec.days && integer(days, 1, 90), 'Advance to a later day up to 90')
    const spec = { ...root.spec, days }
    const all = compare(spec)
    for (const [k, rows] of Object.entries(all))
      ensure(hash(rows.slice(0, root.spec.days)) === hash(root.totals[k]), 'History changed')
    return branch(id, { days })
  }
  function trace(id, person, mode = 'network', through) {
    const r = get(id)
    ensure(r.engine === version, 'Replay needs the original engine version')
    const day = through ?? r.spec.days
    ensure(integer(person, 1, 500) && integer(day, 1, r.spec.days), 'Check person and day')
    const replay = run({ ...r.spec, days: day }, mode, true)
    ensure(hash(replay.totals) === hash(r.totals[mode].slice(0, day)), 'Replay diverged')
    const p = replay.people[person - 1]
    return {
      run: id,
      mode,
      through: day,
      person: code(p.id),
      kind: 'simulated',
      profile: {
        team: p.team + 1,
        role: p.role,
        multi: p.multi,
        pain: p.pain,
        attention: p.attention,
        sensitive: p.sensitive,
      },
      defaultBasis: 'assumed',
      overrides: p.evidence,
      contacts: p.contacts,
      history: p.history,
    }
  }
  function score(id, outcome) {
    const r = get(id)
    fields(outcome, ['study', 'metric', 'day', 'source', 'hits', 'total', 'kind', 'matchedPanel'])
    const { study, metric, day, source, hits, total, kind, matchedPanel } = outcome
    ensure(
      study === r.spec.study &&
        metric === 'unaided_recall' &&
        day === r.spec.days &&
        matchedPanel === true,
      'Study, metric, final day and matched panel required',
    )
    ensure(integer(total, 1, 1e9) && integer(hits, 0, total), 'Invalid outcome counts')
    ensure(ref(source) && ['fixture', 'observed'].includes(kind), 'Need a source and type')
    ensure(
      kind === 'fixture' ? source.startsWith('synthetic:') : !source.startsWith('synthetic:'),
      'Incorrect source type',
    )
    ensure(
      ![...r.spec.profiles, ...r.spec.events].some((x) => x.reference === source),
      'Holdout source is already in inputs',
    )
    const actual = hits / total
    const comparisons = Object.fromEntries(
      Object.entries(r.totals).map(([mode, rows]) => {
        const estimated = rows.at(-1).active / 500
        return [
          mode,
          { estimated, absoluteErrorPP: +(100 * Math.abs(actual - estimated)).toFixed(3) },
        ]
      }),
    )
    const result = {
      run: id,
      outcome,
      actual,
      comparisons,
      status: kind === 'fixture' ? 'demo-only' : 'user-declared-unverified',
    }
    const receipt = db
      .prepare('INSERT OR IGNORE INTO outcomes VALUES(?,?,?)')
      .run(id, new Date().toISOString(), JSON.stringify(result))
    if (!receipt.changes)
      ensure(hash(get(id).calibration) === hash(result), 'Outcome already locked')
    return result
  }
  function list() {
    return db
      .prepare('SELECT id,parent,engine,created FROM runs ORDER BY rowid DESC LIMIT 100')
      .all()
  }
  let studio
  function getStudio() {
    ensure(!readOnly, 'Studio unavailable on a read-only connection')
    return (studio ??= openStudio(db, studioOptions))
  }
  return { get, save, list, branch, advance, trace, score, getStudio, close: () => db.close() }
}
