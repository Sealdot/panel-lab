import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, rmSync } from 'node:fs'
import { openStore } from '../src/store.js'
import { reviewMaterial } from '../src/materials.js'
import { template } from '../src/persona.js'
import { outline, synthesize } from '../src/studies.js'
import { server } from '../src/server.js'
import { once } from 'node:events'

const goal = '跨工具协作',
  stimulus = '最后才展示的可撤销试用'
function fixture(t, file = ':memory:') {
  const db = openStore(file),
    s = db.getStudio()
  let closed = false
  function close() {
    if (!closed) {
      closed = true
      db.close()
    }
  }
  t.after(close)
  const revision = () => s.list().revision
  const ids = s
    .list()
    .people.slice(0, 3)
    .map((p) => p.id)
  const mutate = (op, data) => s.mutate({ op, revision: revision(), ...data })
  const first = (id, day = s.list().day) =>
    s.interview({ op: 'start', id, day, revision: revision(), mode: 'local', limit: 4 })
  const create = (opts = {}, provider) =>
    s.study(
      {
        op: 'create',
        revision: revision(),
        ids,
        mode: 'local',
        guide: outline(goal, stimulus),
        goal,
        stimulus,
        ...opts,
      },
      provider,
    )
  const step = (r, p) => s.study({ op: 'step', id: r.id, cursor: r.cursor }, p)
  return { s, ids, db, first, close, mutate, step, create }
}
async function review(source, text) {
  const packet = await reviewMaterial({
    text,
    source,
    format: 'text',
    date: '2025-12-01',
    authorized: true,
    mode: 'local',
  })
  const profile = {
      ...template(0),
      name: '夏舟',
      role: '未知',
      goal: '',
      concern: '',
      context: '',
    },
    links = {}
  const selected = packet.draft.entries.map((e) => {
    if (e.field) {
      links[e.field] = e.number
      profile[e.field] = e.value
    }
    return {
      number: e.number,
      category: e.category,
      impact: 0,
      cue: e.text.includes('取舍') ? '决策风格' : e.text.includes('习惯') ? '行为偏好' : '',
    }
  })
  return { ...packet, reviewed: true, selected, profile, links }
}
const old = '目标：每周整理表格。\n顾虑：担心历史记录丢失。\n岗位：项目负责人'
const recent =
  '目标：按需复查异常数据。\n顾虑：外部链接太难设置。\n我习惯用两台显示器。\n取舍时我会先考虑能否退回旧版本。'
async function merged(f) {
  const { id } = f.mutate('import', { review: await review('I-01', old) })
  f.mutate('advance', { days: 1 })
  const opts = {
    id,
    review: await review('I-02', recent),
    samePerson: true,
    decisions: { goal: 'update', concern: 'keep' },
  }
  f.mutate('append', opts)
  return { id, opts }
}

test('merge | contrast decisions preserve history and suppress outdated or declined claims', async (t) => {
  const f = fixture(t)
  const { id } = await merged(f)
  const d = f.s.detail(id)
  assert.equal(d.materials.length, 2)
  assert.equal(d.origins.goal.source, 'I-02')
  assert.equal(d.origins.concern.source, 'I-01')
  assert.equal(d.materials[1].archived[0].number, 2)
  assert(!d.memories.some((m) => m.text.includes('外部链接')))
  const now = await f.first(id)
  assert(!JSON.stringify(now).includes('每周整理'))
  assert(!JSON.stringify(now).includes('外部链接'))
  const then = f.s.detail(id, 12)
  assert(!JSON.stringify(then).includes('I-02'))
  assert.equal(then.origins.goal.source, 'I-01')
  assert(JSON.stringify(await f.first(id, 12)).includes('每周整理'))
})
test('signals | preference and decision prompts select endorsed cues only until forgotten', async (t) => {
  const f = fixture(t),
    { id } = await merged(f)
  const { id: session } = await f.first(id)
  for (const [round, question, needle] of [
    [0, '你平时有什么习惯？', '显示器'],
    [1, '你通常怎么做决定？', '退回旧版本'],
  ]) {
    const r = await f.s.interview({ op: 'ask', session, id, round, question })
    assert(r.turns.at(-1).answer.includes(needle))
  }
  f.mutate('advance', { days: 15 })
  const snapshot = (await f.first(id)).snapshot
  assert(!snapshot.memories.some((m) => m.cue))
  assert(!snapshot.traits.some((e) => e.ref === 'P_goal'))
})
test('review | unresolved conflict, wrong subject, partial duplicates and stale revisions cannot merge', async (t) => {
  const f = fixture(t)
  const { id } = f.mutate('import', { review: await review('A', old) })
  const pending = { id, review: await review('B', recent), samePerson: true, decisions: {} }
  assert.throws(() => f.mutate('append', pending))
  assert.throws(() => f.mutate('append', { ...pending, samePerson: false }))
  const duplicate = await review('C', '顾虑：担心历史记录丢失。\n又试了一次。')
  assert.throws(() => f.mutate('append', { ...pending, review: duplicate }), /已经记录/)
  assert.throws(() => f.mutate('append', { ...pending, revision: 0 }), { status: 409 })
  assert.equal(f.s.detail(id).materials.length, 1)
  assert.equal(f.s.list().revision, 1)
})
test('rollback | removing supplement restores field sources, scores and removes project evidence', async (t) => {
  const f = fixture(t),
    { id } = await merged(f)
  let r = await f.create({ ids: [id, f.ids[0]] })
  while (r.next) r = await f.step(r)
  assert(JSON.stringify(r).includes('I-02'))
  assert.throws(() => f.mutate('undo', { id, confirm: 'A' }))
  f.mutate('undo', { id, confirm: 'I-02' })
  assert.equal(f.s.detail(id).origins.goal.source, 'I-01')
  const clean = await f.s.study({ op: 'read', id: r.id })
  assert.equal(clean.removed, 1)
  assert.equal(clean.report.answers, 4)
  assert(!JSON.stringify(clean).includes('I-02'))
  assert(!JSON.stringify(f.s.detail(id)).includes('异常数据'))
})
test('planning | model permission, topical prompts and hidden final scenario', async (t) => {
  const f = fixture(t)
  const payload = { op: 'outline', goal, stimulus, mode: 'model' }
  const model = {
    model: { name: 'test' },
    complete: async (system, input) => {
      assert(!input.includes(stimulus))
      assert(!input.includes('林知遥'))
      return {
        opening: '上次你做了什么？',
        focus: '你有什么顾虑呢？',
        closing: '你会怎么计划下一步？',
      }
    },
  }
  await assert.rejects(f.s.study(payload, model))
  const result = await f.s.study({ ...payload, consent: true }, model)
  assert(result.guide[0].includes(goal))
  assert.equal(result.used, 2)
  await assert.rejects(f.create({ ids: [...f.ids, f.ids[0]] }))
  await assert.rejects(f.create({ ids: [f.ids[0], 'missing'] }))
  assert.equal((await f.s.study({ op: 'list' })).length, 0)
  assert.equal((await f.s.interview({ op: 'list', id: f.ids[0] })).length, 0)
})
test('panel | frozen participants, dynamic probes, isolated concepts, no double submission', async (t) => {
  const f = fixture(t)
  let r = await f.create()
  const stale = r
  f.mutate('advance', { days: 3 })
  r = await f.step(r)
  await assert.rejects(f.step(stale), { status: 409 })
  await assert.rejects(
    f.s.interview({ op: 'finish', id: r.members[0].id, session: r.members[0].session }),
    { status: 409 },
  )
  while (r.next) r = await f.step(r)
  assert.equal(r.completed, 3)
  assert.equal(r.report.answers, 12)
  assert(new Set(r.members.map((m) => m.turns[1].question)).size > 1)
  for (const m of r.members) {
    assert(!JSON.stringify(m.turns.slice(0, 3)).includes(stimulus))
    assert(m.turns[3].refs.includes('X4'))
    assert(!JSON.stringify(m.turns).includes('免费替代'))
    assert(!JSON.stringify(f.s.detail(m.id)).includes(stimulus))
  }
  assert(r.report.themes.every((g) => g.rows.length <= 3))
  assert(!JSON.stringify(r.report).includes(stimulus))
  await f.s.study({ op: 'delete', id: r.id, confirm: r.id })
  assert.equal((await f.s.interview({ op: 'list', id: f.ids[0] })).length, 0)
})
test('coding | deduplicate people and source lines, keep both signs, ignore stimuli and assumptions', () => {
  const e = { ref: 'M1', text: '权限限制', impact: -1, source: 'A', number: 3, basis: '观察' }
  const evidence = [
    e,
    { ...e, ref: 'P_goal' },
    { ...e, ref: 'M2', source: 'B', impact: 1 },
    { ref: 'X2', text: '免费' },
    { ref: 'P_role', basis: '假设', text: '恢复' },
  ]
  const r = synthesize([
    {
      id: '1',
      position: 1,
      name: 'A',
      turns: [
        { seq: 1, evidence },
        { seq: 2, evidence },
      ],
    },
  ])
  assert.equal(r.themes.length, 1)
  assert.equal(r.themes[0].rows.length, 1)
  assert.equal(r.themes[0].rows[0].items.length, 2)
  assert.equal(r.summary.lead.negative.source, 'A')
})
test('persistence4 | after process restart resume from the exact next round', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'panel-'))
  const file = join(dir, 'test.sqlite')
  const f = fixture(t, file)
  const first = await f.step(await f.create())
  f.close()
  const g = fixture(t, file)
  const next = await g.step(first)
  assert.equal(next.report.answers, 2)
  assert.deepEqual(first.members[0].turns[0], next.members[0].turns[0])
  g.close()
  rmSync(dir, { recursive: true, force: true })
})
test('cancellation | withdrawing primary material during inference discards answer and updates count', async (t) => {
  const f = fixture(t),
    { id } = await merged(f)
  let release
  const p = {
    model: { name: 'mock' },
    complete: () =>
      new Promise(
        (resolve) => (release = () => resolve({ answer: '我不知道', refs: [], probe: '' })),
      ),
  }
  const r = await f.create({ ids: [id], mode: 'model', consent: true }, p)
  const work = f.step(r, p)
  await assert.rejects(f.step(r, p), { status: 409 })
  f.mutate('withdraw', { id, confirm: 'I-01' })
  release()
  await assert.rejects(work, { status: 409 })
  const clean = await f.s.study({ op: 'read', id: r.id })
  assert.equal(clean.removed, 1)
  assert.equal(clean.report.answers, 0)
  assert(!JSON.stringify(clean).includes('夏舟'))
})
const event = {
  source: 'TEAM-01',
  date: '2025-10-01',
  title: '发布了新一代互通方案',
  channel: '团队交流',
  delay: 1,
  impact: 1,
  approved: true,
}
test('events | audience, schedule, reading day, forgotten evidence and withdrawal', async (t) => {
  const f = fixture(t)
  const [a, b, c] = f.ids
  const { id } = f.mutate('publish', { event: { ...event, ids: [a, b] } })
  const early = await f.first(a)
  assert(!JSON.stringify(early).includes(event.title))
  assert(!JSON.stringify(await f.first(c)).includes(event.title))
  f.mutate('advance', { days: 3 })
  assert(!JSON.stringify(await f.first(a, 14)).includes(event.title))
  assert(JSON.stringify(await f.first(a)).includes(event.title))
  assert(!JSON.stringify(await f.first(b)).includes(event.title))
  const log = f.s.events()[0]
  assert.equal(log.audience.find((p) => p.id === a).first, 15)
  assert.equal(log.audience.find((p) => p.id === b).first, null)
  f.mutate('advance', { days: 15 })
  assert(!JSON.stringify(await f.first(a)).includes(event.title))
  f.mutate('unpublish', { id, confirm: event.source })
  assert.equal(f.s.events().length, 0)
  assert(!JSON.stringify(f.s.detail(a)).includes(event.title))
  assert.equal((await f.s.interview({ op: 'list', id: a })).length, 2)
})
test('approval4 | event review required and bad recipients roll back as a unit', async (t) => {
  const f = fixture(t)
  const id = f.ids[0]
  const bad = (value) => () => f.mutate('publish', { event: { ...event, ids: [id], ...value } })
  for (const payload of [
    { approved: false },
    { date: '3099-01-01' },
    { delay: 0 },
    { ids: [id, 'unknown'] },
    { ids: [id, id] },
  ])
    assert.throws(bad(payload))
  assert.equal(f.s.events().length, 0)
  assert(!JSON.stringify(f.s.detail(id)).includes(event.title))
})
test('routes4 | study and event HTTP routes with local origin requirements', async (t) => {
  const f = fixture(t)
  const app = server(f.db)
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => app.close())
  const base = 'http://127.0.0.1:' + app.address().port
  for (const path of ['/studies', '/studies.js', '/studies.css', '/api/studio/events'])
    assert.equal((await fetch(base + path)).status, 200)
  const request = (origin) =>
    fetch(base + '/api/studio/study', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ op: 'outline', goal, stimulus }),
    })
  assert.equal((await request('https://outside.example')).status, 403)
  assert.deepEqual((await (await request(base)).json()).guide, outline(goal, stimulus))
})
test('keywords | custom report terms are literal and never appear in interview prompts', async (t) => {
  const f = fixture(t)
  const seen = []
  const model = {
    model: { name: 'fake' },
    complete: async (system, input) => {
      seen.push(input)
      const e = JSON.parse(input).evidence.find(
        (e) => e.ref.startsWith('M') && e.text.includes('同步'),
      )
      return { refs: [e.ref], answer: '我还在考虑同步问题。', probe: '同步时有什么顾虑？' }
    },
  }
  let r = await f.create(
    { mode: 'model', ids: [f.ids[0]], topics: '同步，未展示的标记,.*', consent: true },
    model,
  )
  r = await f.step(r, model)
  assert(!seen[0].includes('未展示的标记'))
  assert(r.report.themes.some((g) => g.label === '自定 · 同步'))
  assert(!r.report.themes.some((g) => g.label === '自定 · .*'))
  await assert.rejects(f.create({ topics: 'a,b,c,d,e,f,g' }))
})
test('retry4 | a failed model attempt is counted, never retried silently, and does not lose progress', async (t) => {
  const f = fixture(t)
  let calls = 0
  const p = {
    model: { name: 'fake' },
    complete: async () => {
      calls++
      throw new Error('interrupted')
    },
  }
  const r = await f.create({ mode: 'model', consent: true, ids: [f.ids[0]] }, p)
  await assert.rejects(f.step(r, p), /interrupted/)
  const next = await f.s.study({ op: 'read', id: r.id })
  assert.equal(next.members[0].attempts, 1)
  assert.equal(next.report.answers, 0)
  assert.equal(calls, 1)
  await assert.rejects(f.step(r, p), { status: 409 })
  assert.equal(calls, 1)
})
