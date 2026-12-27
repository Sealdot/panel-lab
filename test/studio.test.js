import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { template, suggest } from '../src/persona.js'
import { draftService } from '../src/draft.js'
import { openStudio } from '../src/studio.js'
import { openStore } from '../src/store.js'
import { server } from '../src/server.js'
import spec from '../examples/study.json' with { type: 'json' }

function fixture(t, options = {}) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const s = openStudio(db, { seed: false, ...options })
  const write = (op, data = {}) => s.mutate({ op, revision: s.list().revision, ...data })
  const add = (p = {}) => write('create', candidate(p)).id
  const advance = (days = 1) => write('advance', { days })
  const note = (id, overrides) => write('remember', { id, memory: memory(overrides) })
  return { s, db, write, add, advance, note }
}
const candidate = (p = {}) => ({
  source: '合成档案 A',
  method: '手动创建',
  profile: { ...template(0), openness: 50, ...p },
})
const memory = (m = {}) => ({
  text: '减少了配置时间',
  basis: '模拟',
  source: '试验1',
  category: '经历',
  impact: 1,
  half: 7,
  via: '直接记录',
  delay: 0,
  ...m,
})

test('create | quick draft, required review and input validation', async (t) => {
  const { s, write } = fixture(t)
  const draft = draftService({}, () => assert.fail('offline draft made a request'))
  const brief = '一名周末看行业社区的开发工程师。目标：减少切换；顾虑：代码隐私'
  const res = await draft.generate({ brief, mode: 'local' })
  assert.equal(res.profile.role, '开发工程师')
  assert.equal(res.profile.routine, '周末')
  assert.equal(res.profile.goal, '减少切换')
  assert.equal(res.profile.concern, '代码隐私')
  assert.equal(s.list().people.length, 0)
  const { id } = write('create', { profile: res.profile, source: '合成', method: res.method })
  assert.equal(s.detail(id).versions[0].method, '本地建议')
  assert.equal(s.detail(id).versions[0].profile.role, '开发工程师')
  assert.equal(suggest('123456').profile.role, '待确认角色')
  for (const patch of [
    { name: '' },
    { avatar: 12 },
    { openness: '12' },
    { payment: true },
    { routine: '其他' },
  ])
    assert.throws(() => write('create', candidate(patch)))
  assert.equal(s.list().people.length, 1)
  assert.equal(s.list().revision, 1)
})
test('manage | version history, archive, restore and private deletion', (t) => {
  const { s, db, add, write, note, advance } = fixture(t)
  const id = add(),
    other = add()
  note(id)
  advance()
  write('edit', { id, profile: template(1), source: '角色变化' })
  assert.equal(s.detail(id).versions.length, 2)
  assert.equal(s.detail(id).origins.role.version, 2)
  assert.equal(s.detail(id).origins.context.version, 1)
  assert.equal(s.detail(id, 1).origins.role.source, '合成档案 A')
  assert.throws(() => write('edit', { id, profile: template(1), source: '无改动' }))
  assert.equal(s.detail(id, 1).versions[0].profile.role, '产品经理')
  assert.throws(() => write('remove', { id, confirm: id }))
  write('archive', { id })
  advance(3)
  assert.equal(s.detail(id).asOf, 2)
  assert.throws(() => note(id))
  assert.throws(() => write('remove', { id, confirm: other }))
  write('restore', { id })
  assert.deepEqual(
    s.detail(id).history.map((r) => r.day),
    [1, 2, 5],
  )
  assert.throws(() => s.detail(id, 3))
  assert(s.detail(id).memories[0].strength < 1)
  write('archive', { id })
  write('remove', { id, confirm: id })
  assert.throws(() => s.detail(id))
  assert.equal(s.detail(other).asOf, 5)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM persona_contacts').get().n, 0)
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
})
test('persistence | memory survives a database restart and stays isolated', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'studio.db')
  let db = openStore(file)
  const run = db.save(spec)
  const s = db.getStudio()
  const { id } = s.mutate({ op: 'create', revision: 0, ...candidate() })
  const { id: other } = s.mutate({ op: 'create', revision: 1, ...candidate() })
  s.mutate({ op: 'remember', revision: 2, id, memory: memory() })
  const before = s.detail(id)
  db.close()
  db = openStore(file)
  t.after(() => db.close())
  assert.deepEqual(db.getStudio().detail(id), before)
  assert.deepEqual(db.getStudio().detail(other).memories, [])
  assert.equal(db.getStudio().list().people.length, 8)
  assert.equal(db.get(run.id).digest, run.digest)
})
test('evolution | gated weekday delivery, decay and later reinforcement', (t) => {
  const { s, add, advance, note, write } = fixture(t)
  const id = add({ routine: '每周三' })
  note(id, { via: '团队交流', delay: 1, half: 2, impact: 2 })
  assert.equal(s.detail(id).pending.length, 1)
  advance()
  assert.equal(s.detail(id).score, 50)
  advance()
  const row = s.detail(id)
  assert.equal(row.score, 74)
  assert.equal(row.pending.length, 0)
  const memoryId = row.memories[0].id
  advance(2)
  assert.equal(s.detail(id).memories[0].strength, 0.5)
  assert.equal(s.detail(id).score, 62)
  advance(2)
  assert.equal(s.detail(id).memories[0].strength, 0.25)
  assert.equal(s.detail(id).active, 1)
  advance()
  assert.equal(s.detail(id).score, 50)
  write('refresh', { id, memoryId })
  write('refresh', { id, memoryId })
  assert.equal(s.detail(id).score, 74)
  assert.deepEqual(s.detail(id).memories[0].touches, [3, 8])
  assert.deepEqual(s.detail(id, 5).memories[0].touches, [3])
  assert.equal(s.detail(id, 2).memories.length, 0)
  assert.equal(s.detail(id, 2).pending.length, 0)
  assert.throws(() => s.detail(id, 9))
})
test('no same-source amplification, counterevidence survives, withdrawal rebuilds history', (t) => {
  const { s, add, note, advance, write } = fixture(t)
  const id = add(),
    other = add()
  note(id)
  note(other)
  note(id, { text: '相同来源的重复陈述' })
  assert.equal(s.detail(id).score, 62)
  note(id, { text: '担心安全', impact: -1 })
  assert.equal(s.detail(id).score, 50)
  assert.equal(s.detail(id).drivers.length, 2)
  note(id, { text: '未来的消息', delay: 5 })
  const memoryId = s.detail(id).memories[0].id
  advance()
  assert.throws(() => write('revoke', { id: other, memoryId }))
  assert.throws(() => write('refresh', { id: other, memoryId }))
  const impact = s.previewWithdrawal({ op: 'revoke', id, memoryId, revision: s.list().revision })
  assert.equal(impact.totals.memories, 3)
  assert.equal(impact.totals.scheduled, 1)
  assert.equal(write('revoke', { id, memoryId, previewToken: impact.previewToken }).removed, 4)
  assert.equal(s.detail(id).pending.length, 0)
  assert.equal(s.detail(id, 1).active, 0)
  assert(s.detail(id).history.every((r) => r.score === 50))
  advance(6)
  assert.equal(s.detail(id).active, 0)
  assert.equal(s.detail(other).active, 1)
})
test('channel mismatch, disabled facts decay and invalid observations', (t) => {
  const { s, add, note, advance, write } = fixture(t)
  const id = add()
  note(id, { category: '事实', half: 0 })
  note(id, { text: '不会在错误渠道出现', via: '邮件简报' })
  advance(30)
  assert.equal(s.detail(id).memories[0].strength, 1)
  assert.equal(s.detail(id).pending.length, 1)
  for (const override of [
    {},
    { half: 0 },
    { basis: '观察', delay: 3 },
    { category: '事实', half: 7 },
    { basis: '观察', source: '示例a' },
    { basis: '观察', via: '邮件简报' },
  ])
    assert.throws(() => note(id, override))
  const m = s.detail(id).memories[0]
  assert.throws(() => write('refresh', { id, memoryId: m.id }))
})
test('automatic simulation catches up once, opt-out and stale writes are safe', (t) => {
  let now = 120
  const { s, add, write, advance } = fixture(t, { today: () => now })
  const id = add()
  now += 10
  s.sync()
  assert.equal(s.list().day, 1)
  const stale = s.list().revision
  write('automatic', { enabled: true })
  now += 3
  s.sync()
  s.sync()
  assert.equal(s.detail(id).asOf, 4)
  assert.throws(() => s.mutate({ revision: stale, op: 'archive', id }), { status: 409 })
  write('automatic', { enabled: false })
  now += 8
  s.sync()
  assert.equal(s.list().day, 4)
  assert.throws(() => advance(91))
  assert.throws(() => advance(-1))
})
test('failure rolls back an entire day and resume from last checkpoint is deterministic', (t) => {
  const { s, db, add, advance, note } = fixture(t)
  const a = add(),
    b = add()
  note(a, { delay: 2 })
  note(b, { delay: 2 })
  db.exec(
    "CREATE TRIGGER fail BEFORE INSERT ON persona_days WHEN NEW.day=3 BEGIN SELECT RAISE(ABORT,'fail'); END",
  )
  assert.throws(() => advance(4))
  assert.equal(s.list().day, 2)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM persona_contacts').get().n, 0)
  db.exec('DROP TRIGGER fail')
  advance(3)
  assert.equal(s.list().day, 5)
  assert.deepEqual(s.detail(a).history, s.detail(b).history)
  assert.deepEqual(s.detail(a).memories[0].touches, [3])
})
test('model is opt-in per request, bounded to the brief, malformed results cannot be saved', async () => {
  const env = {
    PANEL_AI_URL: 'http://127.0.0.1:9999/v1/chat/completions',
    PANEL_AI_KEY: 'test-only',
    PANEL_AI_MODEL: 'test',
  }
  let calls = 0
  const model = draftService(env, async (url, opts) => {
    calls++
    const data = JSON.parse(opts.body)
    assert.equal(data.messages.length, 2)
    assert.equal(data.messages[1].content, '开发工程师')
    assert.equal(opts.redirect, 'error')
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify(calls === 1 ? template(1) : { ...template(0), extra: true }),
          },
        },
      ],
    })
  })
  const body = { brief: '开发工程师', mode: 'model' }
  await assert.rejects(model.generate(body))
  assert.equal(calls, 0)
  assert(!JSON.stringify(model.model).includes('test-only'))
  assert.equal((await model.generate({ ...body, consent: true })).profile.role, '开发工程师')
  await assert.rejects(model.generate({ ...body, consent: true }), { status: 502 })
  assert.equal(draftService({ ...env, PANEL_AI_URL: 'http://example.org' }).model, null)
})
test('Studio HTTP routes, day cutoffs, local boundary and revision conflict', async (t) => {
  const db = openStore(':memory:')
  const app = server(db, draftService({})).listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => {
    app.close()
    db.close()
  })
  const root = 'http://127.0.0.1:' + app.address().port
  for (const asset of ['/', '/studio', '/studio.js', '/studio.css', '/art.js', '/lab'])
    assert.equal((await fetch(root + asset)).status, 200)
  const url = root + '/api/studio'
  const send = (body, origin = root) =>
    fetch(url, {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  const { revision, people } = await (await fetch(url)).json()
  assert.equal(people.length, 6)
  const id = people[0].id
  const row = await (await fetch(url + '/' + id + '?day=4')).json()
  assert.equal(row.history.length, 4)
  assert(!JSON.stringify(row).includes('同事演示'))
  const cmd = { op: 'advance', revision, days: 3 }
  assert.equal((await send(cmd, 'https://example.org')).status, 403)
  assert.equal((await send(cmd)).status, 200)
  assert.equal((await send(cmd)).status, 409)
  const next = await (await fetch(url + '/' + id)).json()
  assert.equal(next.asOf, 15)
  assert.equal(next.pending.length, 0)
  assert(next.memories.some((m) => m.text.includes('免费替代')))
  assert.equal((await fetch(url + '/' + id + '?day=18')).status, 400)
  assert.equal(
    (await send({ op: 'create', revision: revision + 3, ...candidate({ name: ' ' }) })).status,
    400,
  )
})

test('recall | cutoff, forgotten items, opposite statements, withdrawal and isolation', (t) => {
  const { add, note, s, advance, write } = fixture(t)
  const id = add(),
    other = add()
  const find = (through, query = '同步权限有风险吗') =>
    s.recallAt({ id, through, query, revision: s.list().revision }).items
  note(other, { text: '权限私有记录' })
  note(id, { text: '权限收紧', half: 1 })
  note(id, { text: '同步权限不足', delay: 4, impact: -2, source: '旧工单' })
  advance(3)
  assert.equal(find(1).length, 1)
  assert.equal(find(4).length, 0)
  assert.throws(() => find(5))
  advance()
  for (let i = 0; i < 15; i++) note(id, { text: '同步权限有优化 ' + i, source: 'v' + i })
  const hits = find(5)
  assert.equal(hits.length, 12)
  assert(hits.some((m) => m.impact < 0))
  assert(!hits.some((m) => m.text.includes('私有')))
  const memoryId = hits.find((m) => m.impact < 0).id
  const { previewToken } = s.previewWithdrawal({ op: 'revoke', id, memoryId, revision: s.list().revision })
  write('revoke', { id, memoryId, previewToken })
  assert(!find(5).some((m) => m.impact < 0))
  assert.equal(find(5, '查询不到').length, 0)
})

test('a blank workspace starts on D1 and stays empty on restart', (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const first = openStudio(db, { seed: false }).list()
  assert.equal(first.people.length, 0)
  assert.equal(first.day, 1)
  assert.deepEqual(openStudio(db).list(), first)
})
