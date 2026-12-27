import { line, record, between, pick, channels, requireValue, recall } from './persona.js'
import { safeExcerpt } from './materials.js'
import { randomUUID } from 'node:crypto'

// A reviewed event is queued, never injected into an interview or a prior day.
export function events(db, { get, query, exec, person, memories, add, clock }) {
  db.exec(`CREATE TABLE IF NOT EXISTS world_events(
 id TEXT PRIMARY KEY, added INTEGER NOT NULL, source TEXT UNIQUE NOT NULL, data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS event_deliveries(
 event TEXT NOT NULL REFERENCES world_events(id) ON DELETE CASCADE,
 memory INTEGER PRIMARY KEY REFERENCES persona_memory(id) ON DELETE CASCADE)`)
  function publish(input, day) {
    record(input, ['ids', 'title', 'source', 'date', 'channel', 'impact', 'delay', 'approved'])
    requireValue(input.approved === true, '请核对事件的来源与内容')
    const source = safeExcerpt(line(input.source, 72))
    const title = safeExcerpt(line(input.title, 380))
    const date = line(input.date, 10)
    const now = new Date()
    requireValue(
      /^\d{4}-\d\d-\d\d$/.test(date) &&
        Number.isFinite(Date.parse(date)) &&
        new Date(date).toISOString().slice(0, 10) === date &&
        date <= new Date(+now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
      '请核对事件发生日期',
    )
    const data = {
      title,
      date,
      channel: pick(input.channel, channels),
      impact: between(input.impact, -2, 2),
      delay: between(input.delay, 1, 30),
      reviewed: now.toISOString(),
    }
    const ids = input.ids
    requireValue(
      Array.isArray(ids) && ids.length >= 1 && ids.length <= 50 && new Set(ids).size === ids.length,
      '请选择 1–50 个角色',
    )
    requireValue(
      !get('SELECT 1 FROM world_events WHERE source=?', '事件 · ' + source),
      '该事件编号已使用',
    )
    const id = randomUUID(),
      key = '事件 · ' + source
    exec('INSERT INTO world_events VALUES(?,?,?,?)', id, day, key, JSON.stringify(data))
    for (const target of ids) {
      requireValue(!person(target).archived, '请排除已归档的角色')
      requireValue(!memories(target, day).some((m) => m.source === key), '已有同名来源')
      const mid = add(target, day, {
        via: data.channel,
        impact: data.impact,
        half: 7,
        delay: data.delay,
        text: title,
        source: key,
        basis: '模拟',
        category: '观点',
      })
      exec('INSERT INTO event_deliveries VALUES(?,?)', id, mid)
    }
    return { id }
  }
  function deliveries(id) {
    return query(
      `SELECT m.person,m.id,m.due,
        (SELECT min(day) FROM persona_contacts WHERE memory=m.id) AS first
       FROM event_deliveries d JOIN persona_memory m ON m.id=d.memory
       WHERE d.event=? ORDER BY m.id`,
      id,
    )
  }
  function list() {
    const { day } = clock()
    return query('SELECT * FROM world_events ORDER BY rowid DESC').map((row) => {
      const audience = deliveries(row.id).map((g) => {
        const until = person(g.person).archived ?? day
        const memory = memories(g.person, until).find((m) => m.id === g.id)
        return { id: g.person, first: g.first, remembered: !!recall(memory, until)?.remembered }
      })
      return {
        id: row.id,
        added: row.added,
        source: row.source.slice('事件 · '.length),
        ...JSON.parse(row.data),
        audience,
      }
    })
  }
  function withdrawal(id) {
    const event = get('SELECT source FROM world_events WHERE id=?', id)
    requireValue(event, '世界事件不存在，请刷新后再试', 404)
    return {
      source: event.source.slice('事件 · '.length),
      targets: deliveries(id).map(({ person, id, due, first }) => ({
        person,
        records: [{ id, due, first }],
        fromDay: first,
        rebuildFrom: due,
      })),
    }
  }
  return { list, publish, withdrawal }
}
