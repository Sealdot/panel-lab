import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { once } from 'node:events'
import pkg from '../package.json' with { type: 'json' }
import spec from '../examples/study.json' with { type: 'json' }
import patch from '../examples/profile-patch.json' with { type: 'json' }
import fixture from '../examples/outcome-demo.json' with { type: 'json' }
import { modes, run } from '../src/engine.js'
import { openStore } from '../src/store.js'
import { server } from '../src/server.js'

const totals = (params = {}, mode) => run({ ...spec, ...params }, mode).totals
function create(t, disk = false) {
  const dir = mkdtempSync(join(tmpdir(), 'panel-test-'))
  const path = disk ? join(dir, 'panel.db') : ':memory:'
  const db = openStore(path)
  t.after(() => {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  })
  return { db, path }
}
test('frozen sample reproduces the three-stage narrative', () => {
  const p = run(spec, 'network', true).people[35]
  assert.deepEqual(
    p.first.map((v) => v.day),
    [2, 5, 10],
  )
  assert.equal(p.history[3].reason, '待了解数据权限')
  assert.equal(p.history[6].reason, '愿意进一步了解')
  assert.equal(p.history.at(-1).reason, '优先对比免费方案')
  assert.deepEqual(totals().at(-1), {
    day: 14,
    reached: 281,
    peer: 141,
    active: 281,
    ready: 46,
    teams: 3,
  })
})
test('no spontaneous broadcast, no zero-delay forwarding', () => {
  for (let seed = 1; seed <= 6; seed++) {
    assert(totals({ media: 0, seed }).every((d) => !d.reached && !d.ready))
    assert.deepEqual(totals({ relay: 0, seed }), totals({ seed }, 'direct'))
    for (const mode of modes) {
      const { people, totals: days } = run({ ...spec, seed }, mode, true)
      for (const p of people)
        for (const [i, seen] of p.first.entries()) {
          if (!seen) continue
          if (seen.from >= 0) assert(people[seen.from].first[i].day < seen.day)
          assert(seen.day >= spec.events[i].day)
        }
      assert(days.every((d) => d.active <= d.reached && d.ready <= d.active && d.teams <= 50))
      if (mode === 'broadcast') assert(days.every((d) => d.reached === 500))
    }
  }
})
test('event availability, approval, dedup and blind cutoff', () => {
  const s = structuredClone(spec)
  s.events[0].known = 6
  for (const m of modes)
    assert(
      totals(s, m)
        .slice(0, 5)
        .every((r) => !r.reached),
    )
  s.events[0].approved = false
  for (const m of modes) assert(totals(s, m).every((r) => !r.reached))
  s.events[1].id = 'launch'
  assert.throws(() => run(s))
  assert.deepEqual(totals({ rival: false }).slice(0, 7), totals().slice(0, 7))
  const p = run(spec, 'network', true).people
  for (const agent of p)
    assert.equal(new Set(agent.contacts.map((e) => e.day + e.event)).size, agent.contacts.length)
})
test('half-life, reinforcement and loss of recall', () => {
  const p = run({ ...spec, half: 3 }, 'broadcast', true).people[0]
  assert(Math.abs(p.history[3].launch - 0.5) < 1e-8)
  assert(p.history.at(-1).launch < 0.25)
  assert.equal(p.reason, '已淡忘')
  const q = run({ ...spec, media: 100 }, 'direct', true).people.find(
    (p) => p.contacts.filter((x) => x.event === 'launch').length > 1,
  )
  assert(q)
  for (const c of q.contacts) assert.equal(q.history[c.day - 1][c.event], 1)
})
test('typed overrides, conflict and evidence boundaries', () => {
  const a = run({ ...spec, ...patch }).people[35]
  assert.equal(a.pain, 0.85)
  assert.equal(a.evidence[0].basis, 'inferred')
  const [first] = patch.profiles
  for (const profiles of [
    [first, first],
    [{ ...first, basis: 'observed' }],
    [{ ...first, field: 'name' }],
    [{ ...first, value: 2 }],
  ])
    assert.throws(() => run({ ...spec, profiles }))
  assert.throws(() => run({ ...spec, extra: true }))
  assert.throws(() => run({ ...spec, half: 0 }))
})
test('durable run, identical freeze, branch and time advance', (t) => {
  const { db, path } = create(t, true)
  const r = db.save(spec)
  assert.equal(db.save({ ...spec }).id, r.id)
  assert.equal(db.list().length, 1)
  const fork = db.branch(r.id, patch)
  assert.equal(fork.parent, r.id)
  assert.notEqual(fork.id, r.id)
  assert.notEqual(db.trace(fork.id, 36).profile.pain, db.trace(r.id, 36).profile.pain)
  assert.equal(db.advance(r.id, 21).spec.days, 21)
  assert.throws(() => db.advance(r.id, 4))
  const reader = openStore(path, true)
  assert.deepEqual(reader.get(r.id), r)
  assert.deepEqual(
    reader.trace(r.id, 36, 'network', 4).contacts.map((e) => [e.day, e.first]),
    [
      [2, true],
      [3, false],
    ],
  )
  assert.throws(() => reader.score(r.id, fixture))
  reader.close()
})
test('holdout is isolated, matched, explicit and first-write locked', (t) => {
  const { db } = create(t)
  const r = db.save(spec)
  for (const delta of [
    { hits: 51 },
    { total: 0 },
    { kind: 'observed' },
    { metric: 'purchase' },
    { day: 7 },
    { source: 'synthetic:release' },
    { matchedPanel: false },
    { study: 'other' },
  ])
    assert.throws(() => db.score(r.id, { ...fixture, ...delta }))
  const score = db.score(r.id, fixture)
  assert.equal(score.status, 'demo-only')
  assert.equal(score.comparisons.network.absoluteErrorPP, 8.2)
  assert.deepEqual(db.score(r.id, fixture), score)
  assert.throws(() => db.score(r.id, { ...fixture, hits: 21 }))
  assert.deepEqual(db.get(r.id).totals, r.totals)
  assert.equal(db.branch(r.id, { review: false }).calibration, null)
  const obs = db.score(db.branch(r.id, { relay: 0 }).id, {
    ...fixture,
    source: 'holdout:01',
    kind: 'observed',
  })
  assert.equal(obs.status, 'user-declared-unverified')
})
test('local web UI allows same-origin saves and rejects other origins', async (t) => {
  const { db } = create(t)
  const app = server(db).listen(0, '127.0.0.1')
  await once(app, 'listening')
  try {
    const url = 'http://127.0.0.1:' + app.address().port
    assert.equal((await fetch(url)).status, 200)
    const lab = await (await fetch(url + '/lab')).text()
    assert(lab.includes('研究预览 v' + pkg.version))
    const send = (origin) =>
      fetch(url + '/api/runs', {
        method: 'POST',
        headers: { origin, 'Content-Type': 'application/json' },
        body: JSON.stringify({ spec }),
      })
    assert.equal((await send('https://example.org')).status, 403)
    const result = await (await send(url)).json()
    assert.equal(db.get(result.id).digest, result.digest)
    assert.equal((await fetch(url + '/package.json')).status, 404)
  } finally {
    app.close()
    await once(app, 'close')
  }
})
test('MCP handshake, list and bounded trace; no write tools', (t) => {
  const { db, path } = create(t, true)
  const r = db.save(spec)
  const req = [
    [
      'initialize',
      {
        protocolVersion: '2025-11-25',
        capabilities: {},
        clientInfo: { name: 'test', version: '1' },
      },
    ],
    ['notifications/initialized', {}],
    ['tools/list', {}],
    ['tools/call', { name: 'trace_persona', arguments: { run: r.id, person: 36, day: 3 } }],
    ['tools/call', { name: 'write', arguments: {} }],
  ]
  const input =
    req
      .map(([method, params], i) =>
        JSON.stringify({ jsonrpc: '2.0', id: i === 1 ? undefined : i, method, params }),
      )
      .join('\n') + '\n'
  const proc = spawnSync(process.execPath, ['src/mcp.js'], {
    input,
    env: { ...process.env, PANEL_DB: path },
    encoding: 'utf8',
  })
  assert.equal(proc.status, 0, proc.stderr)
  const lines = proc.stdout
    .trim()
    .split('\n')
    .map((x) => JSON.parse(x))
  assert.equal(lines.length, 4)
  assert.deepEqual(lines[0].result.serverInfo, { name: pkg.name, version: pkg.version })
  assert.equal(lines[1].result.tools.length, 3)
  assert.equal(JSON.parse(lines[2].result.content[0].text).history.length, 3)
  assert.equal(lines[3].error.code, -32602)
})
test('contact lists have no self-links or duplicates, even after permutation', () => {
  for (const mode of ['network', 'shuffle']) {
    for (const p of run(spec, mode).people) {
      assert(!p.peers.includes(p.id))
      assert.equal(new Set(p.peers).size, p.peers.length)
      assert([3, 4].includes(p.peers.length))
      if (mode === 'network')
        assert.equal(p.peers.filter((q) => Math.floor(q / 10) !== p.team).length, 1)
    }
  }
})
test('recall includes the exact threshold and expires the following day', () => {
  for (const half of [3, 5, 7, 11, 21, 44]) {
    const last = 1 + 2 * half
    const { people, totals } = run({ ...spec, days: last + 1, half }, 'broadcast', true)
    assert.equal(people[0].history[half].launch, 0.5)
    assert.equal(people[0].history[last - 1].launch, 0.25)
    assert.equal(totals[last - 1].active, 500)
    assert.equal(totals[last].active, 0)
  }
})
