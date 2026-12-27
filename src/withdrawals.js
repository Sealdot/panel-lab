import { createHash } from 'node:crypto'
import { line, pick, record, requireValue } from './persona.js'

export function withdrawals({ get, query, exec, person, memories, files, world, snapshot }) {
  function roleSource(id, memoryId, day) {
    const { born } = person(id)
    const all = memories(id, day)
    const m = all.find((m) => m.id === memoryId)
    requireValue(m, '该记忆不存在')
    requireValue(
      !files.list(id, day).some((f) => f.source === m.source),
      '这是建档材料，请从角色管理中撤回整份来源',
    )
    const linked = all.filter((row) => row.source === m.source)
    return {
      source: m.source,
      targets: [
        {
          person: id,
          records: linked.map(({ id, due, touches }) => ({ id, due, first: touches[0] ?? null })),
          fromDay: born, // All interviews, including those before the source was added.
          rebuildFrom: Math.min(...linked.map((row) => row.added)),
        },
      ],
    }
  }

  function affectedSessions({ person, fromDay }) {
    if (fromDay == null) return []
    return query(
      `SELECT s.id,s.day,b.study,json_extract(p.spec,'$.goal') AS goal,
        (SELECT count(*) FROM interview_turns WHERE session=s.id) AS answers
       FROM interview_sessions s LEFT JOIN study_seats b ON b.session=s.id
       LEFT JOIN studies p ON p.id=b.study
       WHERE s.person=? AND s.day>=? ORDER BY s.day,s.id`,
      person,
      fromDay,
    )
  }

  // The preview and the write both resolve their own plan in a single transaction.
  // Only metadata is needed. An empty project seat is still a session to remove.
  function plan({ op, id, memoryId, revision }, day) {
    requireValue(line(id, 64) === id, '无效编号')
    const scope = op === 'unpublish' ? world.withdrawal(id) : roleSource(id, memoryId, day)
    const { source } = scope
    const targets = scope.targets.map((target) => ({ ...target, sessions: affectedSessions(target) }))
    const projects = new Map()
    const totals = { scheduled: 0, memories: 0, interviews: 0, projectInterviews: 0, projectAnswers: 0 }
    const people = targets.map(({ person, records, fromDay, sessions }) => {
      const { name } = get(
        `SELECT json_extract(profile,'$.name') AS name FROM persona_versions
         WHERE person=? ORDER BY version DESC LIMIT 1`,
        person,
      )
      const scheduled = records.filter((r) => r.first == null).map((r) => r.due)
      const received = records.filter((r) => r.first != null)
      const first = received.length ? Math.min(...received.map((r) => r.first)) : null
      let projectAnswers = 0
      for (const s of sessions) {
        if (!s.study) continue
        if (!projects.has(s.study))
          projects.set(s.study, { id: s.study, goal: s.goal, day: s.day, interviews: 0, answers: 0 })
        const project = projects.get(s.study)
        project.interviews++
        project.answers += s.answers
        projectAnswers += s.answers
        totals.projectInterviews++
      }
      totals.scheduled += scheduled.length
      totals.memories += received.length
      totals.interviews += sessions.length
      totals.projectAnswers += projectAnswers
      return {
        id: person,
        name,
        first,
        fromDay,
        scheduled,
        memories: received.length,
        earliest: Math.min(...records.map((r) => r.due)),
        interviews: sessions.length,
        projectAnswers,
      }
    })
    // Interviews and study steps do not bump the studio revision. Include session
    // identities and actual turn counts so even same-size replacements are detected.
    const previewToken = createHash('sha256')
      .update(JSON.stringify([op, id, memoryId, revision, source, targets]))
      .digest('hex')
    const preview = { op, source, people, totals, projects: [...projects.values()], previewToken }
    return { preview, targets }
  }

  function preview(input, day) {
    const op = pick(input?.op, ['unpublish', 'revoke'])
    record(input, ['op', 'revision', 'id', ...(op === 'revoke' ? ['memoryId'] : [])])
    return plan(input, day).preview
  }

  function apply(input, day) {
    const { preview, targets } = plan(input, day)
    const event = input.op === 'unpublish'
    if (event) requireValue(line(input.confirm, 72) === preview.source, '请输入正确的事件编号')
    requireValue(
      input.previewToken === preview.previewToken,
      '撤回影响未确认或已变化，未删除任何记录。请重新预览后再确认。',
      409,
    )
    for (const { person, records, sessions, fromDay, rebuildFrom } of targets) {
      for (const s of sessions) exec('DELETE FROM interview_sessions WHERE id=?', s.id)
      for (const r of records)
        exec('DELETE FROM persona_memory WHERE id=? AND person=?', r.id, person)
      // An undelivered event has never contributed to a snapshot.
      if (fromDay == null) continue
      for (const d of query(
        'SELECT day FROM persona_days WHERE person=? AND day>=?',
        person,
        rebuildFrom,
      ))
        snapshot(person, d.day, { deliver: false })
    }
    if (event) {
      exec('DELETE FROM world_events WHERE id=?', input.id)
      return {}
    }
    return { id: input.id, removed: targets[0].records.length }
  }
  return { preview, apply }
}
