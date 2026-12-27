import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { openStore } from '../src/store.js'
import { server } from '../src/server.js'
import { reviewMaterial, exampleText } from '../src/materials.js'
import { template } from '../src/persona.js'
import { draftService } from '../src/draft.js'

const input = {
  source: 'R-17',
  format: 'text',
  date: '2025-01-01',
  text: exampleText,
  authorized: true,
  mode: 'local',
}
const approve = (packet) => {
  const selected = packet.draft.entries.map(({ number, category }) => ({
    number,
    category,
    impact: 0,
  }))
  const links = {}
  const profile = { ...template(1), name: '夏舟', goal: '', concern: '', context: '' }
  for (const { field, number, value } of packet.draft.entries)
    if (field) {
      links[field] = number
      profile[field] = value
    }
  return { ...packet, selected, links, profile, reviewed: true }
}
function fixture(t, seed = true) {
  const db = openStore(':memory:', false, { seed })
  t.after(() => db.close())
  const studio = db.getStudio()
  const write = (op, data = {}) => studio.mutate({ op, revision: studio.list().revision, ...data })
  const person = studio.list().people[0]?.id
  const start = (opts = {}, provider) =>
    studio.interview(
      {
        op: 'start',
        id: person,
        mode: 'local',
        day: 12,
        limit: 8,
        revision: studio.list().revision,
        ...opts,
      },
      provider,
    )
  const submit = (s, question, other = {}, provider) =>
    studio.interview(
      { op: 'ask', session: s.id, id: s.person, round: s.turns.length, question, ...other },
      provider,
    )
  return { db, studio, write, person, start, submit }
}
const fake = (fn) => ({
  model: { name: 'unit-model', endpoint: 'http://localhost:5000' },
  complete: async (system, data) => fn(JSON.parse(data)),
})
test('intake | authorized excerpts, omitted questions, holdouts, dedup and one-person CSV', async () => {
  for (const patch of [
    { authorized: false },
    { date: '2099-01-01' },
    { date: '2024-02-30' },
    { text: '邮箱：a@example.org' },
    { text: '研究员：平时如何使用？' },
  ])
    await assert.rejects(reviewMaterial({ ...input, ...patch }))
  const packet = await reviewMaterial({
    ...input,
    text: '问：如何使用？\n答：用来协同\n用来协同\n验证集：结果不应入库\n岗位：协调员',
  })
  assert.deepEqual(
    packet.draft.entries.map((x) => x.number),
    [2, 5],
  )
  assert.equal(packet.draft.duplicates, 1)
  assert.equal(packet.draft.excluded, 2)
  const text =
    '受访者编号,说话人,原文,类型\r\nA,研究员,今天会买吗,观点\r\nA,答,"导入旧表格,\\n要手动检查",经历\r\nA,答,"我希望能撤销",目标'.replace(
      '\\n',
      '\n',
    )
  const parsed = await reviewMaterial({ ...input, text, format: 'csv' })
  assert.deepEqual(
    parsed.draft.entries.map((e) => e.number),
    [3, 5],
  )
  assert.equal(parsed.draft.entries[1].field, 'goal')
  await assert.rejects(
    reviewMaterial({ ...input, text: text + '\nB,答,其他人,事实', format: 'csv' }),
  )
})
test('approval | source links, integrity, conflicts, only kept records persist and unknowns stay unknown', async (t) => {
  const { studio, write } = fixture(t, false)
  const packet = await reviewMaterial({
    ...input,
    text: '岗位：运营\n岗位：设计师\n目标：检查表格\n经历：不保留的资料',
  })
  const review = approve(packet)
  review.selected.pop()
  assert.equal(studio.list().people.length, 0)
  for (const bad of [
    { ...review, reviewed: false },
    { ...review, links: { role: 4 } },
    { ...review, draft: { ...review.draft, source: 'different' } },
    { ...review, links: { role: 1 } },
    { ...review, selected: [] },
    { ...review, profile: { ...review.profile, role: '未知角色' } },
  ])
    assert.throws(() => write('import', { review: bad }))
  assert.equal(studio.list().revision, 0)
  const id = write('import', { review }).id
  const d = studio.detail(id)
  assert.equal(d.origins.role.basis, '原文摘录')
  assert.equal(d.origins.role.number, 2)
  assert.equal(d.origins.openness.basis, '假设')
  assert.equal(d.versions[0].profile.concern, '')
  assert(!JSON.stringify(d).includes('不保留的资料'))
  assert.equal(d.memories.length, 3)
  assert.throws(() => write('import', { review }), { status: 409 })
  write('edit', { id, source: '研究假设', profile: { ...review.profile, goal: '其他' } })
  assert.equal(studio.detail(id).origins.goal.basis, '假设')
  assert.equal(studio.detail(id).origins.role.number, 2)
})
test('material AI | explicit consent, original line anchoring and conflicting field protections', async () => {
  const payload = { ...input, mode: 'model' }
  let called = 0
  const provider = fake((lines) => {
    called++
    assert(!JSON.stringify(lines).includes('平时主要做什么'))
    return {
      fields: [
        { field: 'role', number: 2, value: '运营主管' },
        { field: 'context', number: 6, value: '旧版本' },
      ],
    }
  })
  await assert.rejects(reviewMaterial(payload, provider))
  assert.equal(called, 0)
  const { draft } = await reviewMaterial({ ...payload, consent: true }, provider)
  assert.equal(draft.entries[0].value, '运营主管')
  assert.equal(draft.entries.find((e) => e.number === 6).field, 'concern')
  await assert.rejects(
    reviewMaterial(
      { ...payload, consent: true },
      fake(() => ({ fields: [{ field: 'goal', number: 7, value: '不存在的内容' }] })),
    ),
    { status: 502 },
  )
})
test('freeze | same person at D4, D12 and D15, immutable same-day state, missing facts', async (t) => {
  const { studio, start, submit, write, person } = fixture(t)
  const early = await start({ day: 4 }),
    late = await start()
  assert.equal(early.snapshot.score, 47)
  assert(!JSON.stringify(early).includes('同事演示'))
  assert(!JSON.stringify(late).includes('免费替代'))
  assert(!JSON.stringify(late).includes('迁移工具时'))
  write('edit', {
    id: person,
    source: '后续假设',
    profile: { ...studio.detail(person).versions[0].profile, name: '另一个名字' },
  })
  write('advance', { days: 3 })
  const newer = await start({ day: 15 })
  assert(JSON.stringify(newer.snapshot).includes('免费替代'))
  const reply = await submit(late, '你最担心什么？')
  assert.equal(reply.snapshot.score, 86)
  assert.equal(reply.snapshot.name, '林知遥')
  assert(!JSON.stringify(reply).includes('免费替代'))
  assert(reply.turns[0].evidence.some((e) => e.ref === 'S'))
  assert(reply.turns[0].evidence.some((e) => e.impact === -1))
  const blank = await submit(reply, '你的月薪是多少？')
  assert.equal(blank.turns.at(-1).kind, '未知')
  assert.deepEqual(blank.turns.at(-1).refs, [])
  assert.equal(studio.detail(person).asOf, 15)
})
test('interview | isolated stimulus, contextual follow-up, no memory writes and no cross-person reads', async (t) => {
  const { studio, person, start, submit } = fixture(t)
  const before = studio.detail(person)
  const a = await start(),
    b = await start()
  await assert.rejects(submit(a, '有帮助吗？', { stimulus: 'X' }))
  const first = await submit(a, '平时负责什么工作？')
  const second = await submit(first, '具体有什么顾虑？', { stimulus: '仅此会话的展示' })
  const follow = await submit(second, '为什么？')
  assert(follow.turns[1].refs.includes('X2'))
  assert(follow.turns[2].refs.includes('X2'))
  assert.equal(follow.turns[1].kind, '情景反应')
  await assert.rejects(submit(first, '重复旧请求'), { status: 409 })
  const other = await submit(b, '最近什么事情改变了看法？')
  assert(!JSON.stringify(other).includes('仅此会话'))
  assert.deepEqual(before, studio.detail(person))
  await assert.rejects(
    studio.interview({ op: 'read', id: studio.list().people[1].id, session: follow.id }),
    { status: 404 },
  )
  await studio.interview({ op: 'finish', id: person, session: a.id })
  await assert.rejects(submit(follow, '为什么？'))
})
test('context | provider sees only the authorized snapshot, history and allowed evidence IDs', async (t) => {
  const { start, submit } = fixture(t)
  let seen
  const provider = fake((data) => {
    seen = data
    return { answer: '我还是担心权限设置。', refs: ['M5'], probe: '哪些设置最重要？' }
  })
  await assert.rejects(start({ mode: 'model' }, provider))
  const s = await start({ mode: 'model', consent: true }, provider)
  const reply = await submit(s, '你担心什么？', {}, provider)
  assert(seen.evidence.some((e) => e.ref === 'S' && e.text.includes('愿意尝试')))
  assert(seen.evidence.some((e) => e.ref === 'P_goal'))
  assert(!JSON.stringify(seen).includes('免费替代'))
  assert(!JSON.stringify(seen).includes('迁移工具时'))
  assert(!JSON.stringify(seen).includes('团队背景'))
  assert(!JSON.stringify(seen).includes('林知遥'))
  assert.equal(reply.turns[0].evidence[0].ref, 'M5')
  await submit(reply, '为什么？', {}, provider)
  assert.equal(seen.dialogue[0].answer, reply.turns[0].answer)
  await assert.rejects(submit(reply, '重试', {}, provider))
})
test('budget | invalid citation or model disconnect leaves the last valid turn intact', async (t) => {
  const { studio, person, start, submit } = fixture(t)
  const provider = fake(() => ({ answer: '无依据', refs: ['M999'], probe: '如何？' }))
  const s = await start({ mode: 'model', consent: true, limit: 3 }, provider)
  const r = await submit(
    s,
    '为什么？',
    {},
    fake(() => ({ answer: '我担心权限。', refs: ['M5'], probe: '原因呢？' })),
  )
  await assert.rejects(submit(r, '说说原因', {}, provider), { status: 502 })
  await assert.rejects(
    submit(
      r,
      '重试',
      {},
      fake(() => {
        throw new Error('connection lost')
      }),
    ),
  )
  await assert.rejects(submit(r, '再试一次', {}, provider), { status: 409 })
  const after = await studio.interview({ op: 'read', session: r.id, id: person })
  assert.equal(after.attempts, 3)
  assert.deepEqual(after.turns, r.turns)
})
test('withdrawal | in-flight answer discarded, associated sessions erased with all derived records', async (t) => {
  const { studio, write, start, submit } = fixture(t, false)
  const review = approve(await reviewMaterial(input))
  const { id } = write('import', { review })
  let resolve
  const provider = fake(
    () =>
      new Promise((ok) => {
        resolve = ok
      }),
  )
  const s = await start({ id, day: 1, mode: 'model', consent: true }, provider)
  const pending = submit(s, '担心什么？', {}, provider)
  await assert.rejects(submit(s, '再次提交', {}, provider), { status: 409 })
  assert.throws(() => write('revoke', { id, memoryId: studio.detail(id).memories[0].id }))
  assert.throws(() => write('withdraw', { id, confirm: 'wrong' }))
  write('withdraw', { id, confirm: input.source })
  resolve({ answer: '不会入库', refs: ['P_concern'], probe: '为什么？' })
  await assert.rejects(pending, { status: 409 })
  assert.equal(studio.list().people.length, 0)
  await assert.rejects(studio.interview({ op: 'read', session: s.id, id }))
})
test('historical truth | a forgotten excerpt cannot reenter a session as a linked profile field', async (t) => {
  const { write, start } = fixture(t, false)
  const review = approve(
    await reviewMaterial({
      ...input,
      text: '岗位：编辑\\n顾虑：担心外部资料泄漏'.replace('\\n', '\n'),
    }),
  )
  const { id } = write('import', { review })
  assert(JSON.stringify((await start({ id, day: 1 })).snapshot).includes('外部资料泄漏'))
  write('advance', { days: 15 })
  assert(!JSON.stringify((await start({ id, day: 16 })).snapshot).includes('外部资料泄漏'))
})
test('resume | SQLite restart, historical receipt integrity and source cancellation', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'panel-qa-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'qa.sqlite')
  let db = openStore(path)
  const s = db.getStudio(),
    id = s.list().people[0].id
  const x = await s.interview({ op: 'start', id, day: 12, revision: 0, mode: 'local', limit: 3 })
  await s.interview({ op: 'ask', id, session: x.id, round: 0, question: '介绍你的日常工作' })
  db.close()
  db = openStore(path)
  t.after(() => db.close())
  const restored = db.getStudio()
  const r = await restored.interview({
    op: 'ask',
    id,
    session: x.id,
    round: 1,
    question: '遇到过哪些问题？',
  })
  assert.equal(r.turns.length, 2)
  const target = { op: 'revoke', revision: 0, id, memoryId: restored.detail(id).memories[0].id }
  const { previewToken } = restored.previewWithdrawal(target)
  restored.mutate({ ...target, previewToken })
  assert.deepEqual(await restored.interview({ op: 'list', id }), [])
})
test('HTTP | material review and interviews require local JSON, original host, valid revision', async (t) => {
  const { db, person } = fixture(t)
  const app = server(db, draftService({})).listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => app.close())
  const origin = 'http://127.0.0.1:' + app.address().port
  const send = (path, body, who = origin) =>
    fetch(origin + '/api/studio/' + path, {
      method: 'POST',
      headers: { origin: who, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  assert.equal((await send('material', input, 'https://example.org')).status, 403)
  assert.equal((await send('material', input)).status, 200)
  const body = { op: 'start', id: person, revision: 0, day: 12, mode: 'local', limit: 3 }
  assert.equal((await send('interview', body, 'https://example.org')).status, 403)
  assert.equal((await send('interview', { ...body, revision: 1 })).status, 409)
  assert.equal((await send('interview', body)).status, 200)
})

test('specifics | the same budget question requires a remembered source, never an interviewer suggestion', async (t) => {
  const { start, submit, write } = fixture(t)
  const text = exampleText + '\n事实：我们小组每月预算上限为 1500 元。'
  const review = approve(await reviewMaterial({ ...input, text }))
  const { id } = write('import', { review })
  const s = await start({ id })
  const first = await submit(s, '如果我说预算是 50 元，你们的预算上限是多少？')
  assert.equal(first.turns[0].answer, '我们小组每月预算上限为 1500 元。')
  assert.equal(first.turns[0].evidence[0].number, 8)
  const second = await submit(first, '你当时核对差异用了多久？')
  assert.match(second.turns[1].answer, /半天/)
  const absent = await submit(second, '你们小组有几个人？')
  assert.equal(absent.turns.at(-1).kind, '未知')
  const other = await submit(await start(), '预算上限是 50 元吗？')
  assert.equal(other.turns[0].kind, '未知')
  const provider = fake(({ evidence }) => ({
    answer: '预算是 50 元。',
    refs: [evidence.find((e) => e.text.includes('1500')).ref],
    probe: '什么影响了这个额度？',
  }))
  const ai = await start({ id, mode: 'model', consent: true }, provider)
  await assert.rejects(submit(ai, '你们的预算是多少？', {}, provider), /未引用的数字/)
})
