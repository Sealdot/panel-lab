import { approvedMaterial } from './materials.js'
import { pick, requireValue, record } from './persona.js'

const fields = ['role', 'context', 'goal', 'concern']
const normalize = (s) => s.normalize('NFKC').replace(/\s+/g, '')
export function sources(db, { query, get, exec, create, versions, add, writeVersion, snapshot }) {
  // v0.3 primary sources stay intact. Each follow-up carries only its delta.
  db.exec(`CREATE TABLE IF NOT EXISTS supplements(
    person TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
    version INTEGER NOT NULL, day INTEGER NOT NULL, source TEXT UNIQUE NOT NULL,
    digest TEXT UNIQUE NOT NULL, data TEXT NOT NULL,
    PRIMARY KEY(person,version))`)
  function list(id, day) {
    const original = get('SELECT data FROM persona_sources WHERE person=?', id)
    if (!original) return []
    return [
      { ...JSON.parse(original.data), version: 1 },
      ...query(
        'SELECT data FROM supplements WHERE person=? AND day<=? ORDER BY version',
        id,
        day,
      ).map((r) => JSON.parse(r.data)),
    ]
  }
  function apply(id, day, all) {
    const files = list(id, day)
    if (!files.length) return files
    const bySource = new Map(files.map((f) => [f.source, f]))
    for (const m of all) {
      const file = bySource.get(m.source)
      if (!file?.numbers[m.id]) continue
      m.number = file.numbers[m.id]
      m.cue = file.cues?.[m.number] || ''
      if (files.some((f) => f.retired?.includes(m.id))) m.retired = true
    }
    return files
  }
  function ingest(body, day, prior) {
    const { hash, rows, ...meta } = approvedMaterial(body.review)
    const { source, demo, citations } = meta
    requireValue(
      !get(
        'SELECT 1 FROM persona_sources WHERE source=? OR digest=? UNION ALL SELECT 1 FROM supplements WHERE source=? OR digest=?',
        source,
        hash,
        source,
        hash,
      ),
      '来源编号或同一组摘录已导入，请先核对原角色',
      409,
    )
    const id = prior?.id ?? create({ profile: body.review.profile, material: true, source }, day)
    const numbers = {},
      cues = {},
      retired = [],
      decisions = {},
      archived = []
    const version = prior ? prior.versions[0].version + 1 : 1
    const suppressed = new Set()
    if (prior) {
      requireValue(
        prior.evidence && prior.evidence.demo === demo && !prior.archived,
        '仅可向同类材料创建的使用中角色追加，示例与研究材料需分开',
      )
      requireValue(body.samePerson === true, '请核对两份材料来自同一人')
      record(body.decisions, fields)
      const before = prior.versions[0].profile
      const next = { ...before }
      const known = new Set(prior.memories.map((m) => normalize(m.text)))
      requireValue(
        ![...prior.memories, ...prior.pending].some((m) => m.source === source),
        '请另设来源编号',
      )
      for (const r of rows)
        requireValue(
          !known.has(normalize(r.text)),
          '第 ' + r.number + ' 行已经记录，请取消勾选以免重复计入',
        )
      for (const field of fields) {
        const old = before[field],
          proposed = body.review.profile[field],
          anchor = citations[field]
        const selected = body.review.draft.entries.filter(
          (r) => r.field === field && rows.some((item) => item.number === r.number),
        )
        requireValue(!selected.length || anchor, '请为保留的档案候选选择原文，或取消勾选')
        if (!anchor) continue
        const changed = old && old !== '未知' && old !== proposed
        const choice = changed ? pick(body.decisions[field], ['keep', 'update']) : 'update'
        decisions[field] = choice
        for (const r of selected) if (r.number !== anchor.number) suppressed.add(r.number)
        if (choice === 'keep') {
          suppressed.add(anchor.number)
          delete citations[field]
        } else {
          next[field] = proposed
          const origin = prior.origins[field]
          const last = prior.memories.find(
            (m) => origin.number && m.source === origin.source && m.number === origin.number,
          )
          if (last) retired.push(last.id)
        }
      }
      for (const c of Object.values(citations))
        requireValue(!suppressed.has(c.number), '同一条摘录不能同时用作当前档案和备查，请拆行处理')
      writeVersion(id, day, version, next, source, '追加材料')
    }
    for (const r of rows) {
      if (suppressed.has(r.number)) {
        archived.push({ number: r.number, text: r.text })
        continue
      }
      if (r.cue) cues[r.number] = r.cue
      const mid = add(id, day, {
        source,
        text: r.text,
        category: r.category,
        impact: r.impact,
        via: '直接记录',
        delay: 0,
        half: r.category === '事实' ? 0 : 7,
        basis: demo ? '模拟' : '观察',
      })
      numbers[mid] = r.number
    }
    const data = JSON.stringify({
      ...meta,
      version,
      day,
      decisions,
      archived,
      retired,
      numbers,
      cues,
      approvedAt: new Date().toISOString(),
    })
    if (prior)
      exec('INSERT INTO supplements VALUES(?,?,?,?,?,?)', id, version, day, source, hash, data)
    else exec('INSERT INTO persona_sources VALUES(?,?,?,?)', id, source, hash, data)
    snapshot(id, day)
    return { id }
  }
  function undo(id, day, confirm) {
    const last = list(id, day).at(-1)
    requireValue(last?.version > 1 && last.source === confirm, '请输入最后一次追加的来源编号')
    requireValue(
      versions(id, day)[0].version === last.version,
      '后续已有档案修订，不能单独回退。可从更多菜单撤回整个角色。',
      409,
    )
    exec('DELETE FROM interview_sessions WHERE person=?', id)
    for (const mid of Object.keys(last.numbers))
      exec('DELETE FROM persona_memory WHERE person=? AND id=?', id, Number(mid))
    exec('DELETE FROM supplements WHERE person=? AND version=?', id, last.version)
    exec('DELETE FROM persona_versions WHERE person=? AND version=?', id, last.version)
    for (const d of query('SELECT day FROM persona_days WHERE person=? AND day>=?', id, last.day))
      snapshot(id, d.day, { deliver: false })
    return { id }
  }
  return { list, apply, ingest, undo }
}
