import { events } from './events.js'
import { studies } from './studies.js'
import { sources } from './sources.js'
import { interviews } from './interview.js'
import { randomUUID } from 'node:crypto'
import {
  available,
  between,
  line,
  pick,
  project,
  record,
  retrieve,
  requireValue,
  template,
  validateMemory,
  validateProfile,
} from './persona.js'

const schema = `
CREATE TABLE IF NOT EXISTS studio_clock(
 id INTEGER PRIMARY KEY CHECK(id=1), day INTEGER NOT NULL, revision INTEGER NOT NULL,
 auto INTEGER NOT NULL, anchor INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS personas(
 id TEXT PRIMARY KEY, born INTEGER NOT NULL, archived INTEGER, demo INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS persona_sources(
 person TEXT PRIMARY KEY REFERENCES personas(id) ON DELETE CASCADE,
 source TEXT UNIQUE NOT NULL, digest TEXT UNIQUE NOT NULL, data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS persona_versions(
 person TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE, version INTEGER NOT NULL,
 day INTEGER NOT NULL, profile TEXT NOT NULL, method TEXT NOT NULL, source TEXT NOT NULL,
 PRIMARY KEY(person,version)
);
CREATE TABLE IF NOT EXISTS persona_memory(
 id INTEGER PRIMARY KEY AUTOINCREMENT, person TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
 added INTEGER NOT NULL, due INTEGER NOT NULL, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS memory_owner ON persona_memory(person,id);
CREATE TABLE IF NOT EXISTS persona_contacts(
 memory INTEGER REFERENCES persona_memory(id) ON DELETE CASCADE, day INTEGER NOT NULL,
 PRIMARY KEY(memory,day)
);
CREATE TABLE IF NOT EXISTS persona_days(
 person TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE, day INTEGER NOT NULL,
 version INTEGER NOT NULL, score INTEGER NOT NULL, attitude TEXT NOT NULL, active INTEGER NOT NULL,
 PRIMARY KEY(person,day)
);
`

const keys = {
  create: ['profile', 'method', 'source'],
  import: ['review'],
  append: ['id', 'review', 'samePerson', 'decisions'],
  undo: ['id', 'confirm'],
  withdraw: ['id', 'confirm'],
  edit: ['id', 'profile', 'source'],
  archive: ['id'],
  restore: ['id'],
  remove: ['id', 'confirm'],
  remember: ['id', 'memory'],
  refresh: ['id', 'memoryId'],
  revoke: ['id', 'memoryId'],
  advance: ['days'],
  automatic: ['enabled'],
  publish: ['event'],
  unpublish: ['id', 'confirm'],
}
export const utcDay = () => Math.floor(Date.now() / 86400000)
export function openStudio(db, { today = utcDay, seed = true } = {}) {
  const query = (sql, ...args) => db.prepare(sql).all(...args)
  const get = (sql, ...args) => db.prepare(sql).get(...args)
  const exec = (sql, ...args) => db.prepare(sql).run(...args)
  function atomic(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const answer = fn()
      db.exec('COMMIT')
      return answer
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  const clock = () => get('SELECT * FROM studio_clock WHERE id=1')
  function person(id) {
    const row = get('SELECT * FROM personas WHERE id=?', line(id, 64))
    requireValue(row, '没有找到该角色', 404)
    return row
  }
  function versions(id, day) {
    return query(
      'SELECT * FROM persona_versions WHERE person=? AND day<=? ORDER BY version DESC',
      id,
      day,
    ).map((v) => ({ ...v, profile: JSON.parse(v.profile) }))
  }
  function memories(id, day) {
    return query(
      `SELECT m.id,m.added,m.due,m.data, c.day FROM persona_memory m
   LEFT JOIN persona_contacts c ON c.memory=m.id AND c.day<=? WHERE m.person=? AND m.added<=?
   ORDER BY m.id,c.day`,
      day,
      id,
      day,
    ).reduce((rows, m) => {
      if (rows.at(-1)?.id !== m.id)
        rows.push({ id: m.id, added: m.added, due: m.due, ...JSON.parse(m.data), touches: [] })
      if (m.day !== null) rows.at(-1).touches.push(m.day)
      return rows
    }, [])
  }
  function writeVersion(id, day, version, profile, source, method) {
    exec(
      'INSERT INTO persona_versions VALUES(?,?,?,?,?,?)',
      id,
      version,
      day,
      JSON.stringify(validateProfile(profile)),
      method,
      line(source, 80),
    )
  }
  function create(body, day, demo = false) {
    requireValue(
      get('SELECT COUNT(*) AS n FROM personas WHERE demo=0').n < 500,
      '工作区最多容纳 500 个自建角色',
    )
    const id = randomUUID()
    exec('INSERT INTO personas VALUES(?,?,NULL,?)', id, day, Number(demo))
    writeVersion(
      id,
      day,
      1,
      body.profile,
      body.source,
      body.material
        ? '材料建档'
        : demo
          ? '示例'
          : pick(body.method, ['手动创建', '本地建议', '模型建议', '复制档案']),
    )
    return id
  }
  function add(id, day, input) {
    const m = validateMemory(input)
    const previous = memories(id, day).find((v) => v.source === m.source && v.text === m.text)
    requireValue(!previous, '同一来源已有这条记忆，请用“再次接触”')
    return Number(
      exec(
        'INSERT INTO persona_memory(person,added,due,data) VALUES(?,?,?,?)',
        id,
        day,
        day + m.delay,
        JSON.stringify(m),
      ).lastInsertRowid,
    )
  }
  function snapshot(id, day, { deliver = true } = {}) {
    const [v] = versions(id, day)
    const all = memories(id, day)
    files.apply(id, day, all)
    if (deliver) {
      for (const m of all) {
        if (!m.touches.length && available(v.profile, m, day)) {
          exec('INSERT INTO persona_contacts VALUES(?,?)', m.id, day)
          m.touches.push(day)
        }
      }
    }
    const { score, attitude, active } = project(v.profile, all, day)
    exec(
      'INSERT OR REPLACE INTO persona_days VALUES(?,?,?,?,?,?)',
      id,
      day,
      v.version,
      score,
      attitude,
      active,
    )
  }
  function tick(day) {
    for (const { id } of query('SELECT id FROM personas WHERE archived IS NULL')) snapshot(id, day)
    exec('UPDATE studio_clock SET day=? WHERE id=1', day)
  }
  function initDemo() {
    const profiles = [0, 1, 2, 4, 5, 3].map((index, i) => {
      const p = template(index)
      p.context = [
        'B2B 协作软件 · 12 人产品团队',
        '开发工具 · 远程协作',
        '数字产品 · 设计系统',
        '企业平台 · 研发管理',
        '企业服务 · 用户体验',
        '消费品牌 · 增长团队',
      ][i]
      if (!i) {
        p.goal = '让不同工具里的项目规则保持一致，减少每周手动同步的时间。'
        p.concern = '跨工作区同步时，敏感数据会被谁看到？'
      }
      return create({ profile: p, source: '虚构档案 ' + (i + 1) }, 1, true)
    })
    const items = [
      ['日常使用三种项目工具，负责协调产品、设计和研发。', '事实', '团队背景', 0, 0, 1],
      ['去年迁移工具时遇到过权限配置丢失的问题。', '经历', '迁移复盘', -1, 4, 2],
      ['每周五都要手动核对多个项目的协作规则。', '经历', '例会记录', 1, 14, 5],
      ['了解到新版本支持跨工具同步，打算先在小组里测试。', '经历', '产品更新', 1, 7, 8],
      ['担心自动同步会把内部资料带到外部工作区。', '观点', '团队交流', -1, 7, 10],
      ['同事演示了如何限定同步范围，权限疑虑有所缓解。', '经历', '小组演示', 2, 7, 12],
      ['收到关于免费替代方案的讨论，想再比较切换成本。', '观点', '同事推荐', -2, 10, 15],
    ]
    items.forEach(([text, category, source, impact, half, due]) =>
      add(profiles[0], 1, {
        text,
        category,
        source,
        impact,
        half,
        delay: due - 1,
        via: due === 1 ? '直接记录' : '团队交流',
        basis: '模拟',
      }),
    )
    const tests = [
      [
        '读到接口公开说明，开始评估能否接入现有开发工具。',
        '试用时需要额外申请代码库权限，暂时搁置。',
      ],
      ['在设计社区看到组件同步的演示。', '与开发同事试用后，发现命名规范可以直接复用。'],
      ['客户要求提供完整的访问日志。', '收到新版本的审计能力说明。'],
      ['回访中发现多人协作常常出现版本冲突。', '试验组不方便迁移已有访谈记录。'],
      ['运营团队正在整合分散的活动看板。', '看到自动汇总功能，决定记录下一次试用体验。'],
    ]
    tests.forEach((pair, i) =>
      pair.forEach((text, j) =>
        add(profiles[i + 1], 1, {
          text,
          category: '经历',
          source: '示例记录 ' + (j + 1),
          impact: j ? (i % 3 === 0 ? -1 : 2) : 1,
          half: 7,
          delay: j ? 9 : 2,
          via: '直接记录',
          basis: '模拟',
        }),
      ),
    )
    for (let d = 1; d <= 12; d++) tick(d)
  }
  // The demo is installed once, only on first access to the Studio.
  db.exec(schema)
  const files = sources(db, { query, get, exec, create, versions, add, writeVersion, snapshot })
  const world = events(db, { get, query, exec, person, memories, add, snapshot, clock })
  if (!clock())
    atomic(() => {
      if (clock()) return
      exec('INSERT INTO studio_clock VALUES(1,1,0,0,?)', today())
      if (seed) initDemo()
    })
  function checkRevision(revision) {
    const c = clock()
    requireValue(c.revision === revision, '工作台已更新，请刷新后再试', 409)
    return c
  }
  // One transaction per day. A retry with a stale revision cannot advance twice.
  function advance(revision, count, automatic = false) {
    between(count, 1, 90)
    for (let i = 0; i < count; i++)
      atomic(() => {
        const c = checkRevision(revision + i)
        tick(c.day + 1)
        exec(
          'UPDATE studio_clock SET revision=revision+1,anchor=anchor+? WHERE id=1',
          Number(automatic),
        )
      })
  }
  function sync() {
    const c = clock(),
      gap = today() - c.anchor
    if (c.auto && gap > 0) advance(c.revision, Math.min(gap, 90), true)
  }
  function list() {
    const { day, revision, auto } = clock()
    const people = query(
      `SELECT p.*,d.day AS asOf,d.version,d.score,d.attitude,d.active,v.profile FROM personas p
   JOIN persona_days d ON d.person=p.id AND d.day=COALESCE(p.archived,?)
   JOIN persona_versions v ON v.person=p.id AND v.version=d.version ORDER BY p.demo ASC, p.rowid DESC`,
      day,
    )
      .map((p) => ({ ...p, profile: JSON.parse(p.profile) }))
      .sort((a, b) => (a.demo && b.demo ? a.profile.avatar - b.profile.avatar : 0))
    return { day, revision, auto: Boolean(auto), people }
  }
  function detail(id, through) {
    const p = person(id)
    const { day, revision } = clock()
    const until =
      through === undefined ? (p.archived ?? day) : between(through, p.born, p.archived ?? day)
    const history = query(
      'SELECT day,version,score,attitude,active FROM persona_days WHERE person=? AND day<=? ORDER BY day',
      id,
      until,
    )
    requireValue(history.at(-1)?.day === until, '该日期角色未参与演进', 404)
    const v = versions(id, until),
      all = memories(id, until)
    const materials = files.apply(id, until, all)
    const evidence = materials[0] ?? null
    const state = project(v[0].profile, all, until)
    // An unrelated edit must not change a field's provenance.
    const origins = {}
    for (const key of Object.keys(v[0].profile)) {
      let index = 0
      while (
        !materials.some((f) => f.version === v[index].version && f.citations[key]) &&
        v[index + 1] &&
        v[index + 1].profile[key] === v[0].profile[key]
      )
        index++
      const { day, version, method, source } = v[index]
      const file = materials.find((f) => f.version === version)
      const citation = file?.citations[key]
      origins[key] = {
        day,
        version,
        method,
        source,
        basis: citation ? (evidence.demo ? '示例摘录' : '原文摘录') : '假设',
        ...citation,
      }
    }
    // Planned exposures are visible to the operator only in the current view.
    const pending = through === undefined ? all.filter((m) => !m.touches.length) : []
    return {
      ...p,
      archived: p.archived <= until ? p.archived : null,
      asOf: until,
      revision,
      history,
      versions: v,
      origins,
      evidence,
      materials,
      pending,
      ...state,
    }
  }
  function mutate(body) {
    const op = body?.op
    requireValue(typeof op === 'string' && Object.hasOwn(keys, op), '未知操作')
    record(body, ['op', 'revision', ...keys[op]])
    const { revision, id } = body
    if (op === 'advance') {
      advance(revision, body.days)
      return {}
    }
    return atomic(() => {
      const { day } = checkRevision(revision)
      exec('UPDATE studio_clock SET revision=revision+1 WHERE id=1')
      if (op === 'publish') return world.publish(body.event, day)
      if (op === 'unpublish') return world.withdraw(id, body.confirm)
      if (op === 'automatic') {
        requireValue(typeof body.enabled === 'boolean', '请确定是否启用')
        exec('UPDATE studio_clock SET auto=?,anchor=? WHERE id=1', Number(body.enabled), today())
        return {}
      }
      if (op === 'import') return files.ingest(body, day)
      if (op === 'append') return files.ingest(body, day, detail(id))
      if (op === 'undo') return files.undo(id, day, body.confirm)
      if (op === 'create') {
        const newId = create(body, day)
        snapshot(newId, day)
        return { id: newId }
      }
      const p = person(id)
      if (op === 'withdraw') {
        const evidence = files.list(id, day)[0]
        requireValue(evidence && body.confirm === evidence.source, '请确认撤回此材料及其衍生角色')
        exec('DELETE FROM personas WHERE id=?', id)
        return {}
      }
      if (op === 'remove') {
        requireValue(p.archived && body.confirm === id, '请先归档该角色并确认删除')
        exec('DELETE FROM personas WHERE id=?', id)
        return {}
      }
      if (op === 'revoke') {
        // Remove all memories under this source for this person and rebuild
        // all affected projections, including archived days, without re-delivery.
        const all = memories(id, day)
        const m = all.find((m) => m.id === body.memoryId)
        requireValue(m, '该记忆不存在')
        requireValue(
          !files.list(id, day).some((f) => f.source === m.source),
          '这是建档材料，请从角色管理中撤回整份来源',
        )
        exec('DELETE FROM interview_sessions WHERE person=?', id)
        const linked = all.filter((row) => row.source === m.source)
        for (const row of linked)
          exec('DELETE FROM persona_memory WHERE id=? AND person=?', row.id, id)
        const first = Math.min(...linked.map((row) => row.added))
        for (const d of query('SELECT day FROM persona_days WHERE person=? AND day>=?', id, first))
          snapshot(id, d.day, { deliver: false })
        return { id, removed: linked.length }
      }
      if (op === 'restore') {
        requireValue(p.archived, '角色已在使用中')
        exec('UPDATE personas SET archived=NULL WHERE id=?', id)
      } else {
        requireValue(!p.archived, '角色已归档')
        if (op === 'archive') {
          exec('UPDATE personas SET archived=? WHERE id=?', day, id)
          return { id }
        }
        if (op === 'edit') {
          const [v] = versions(id, day)
          const next = validateProfile(body.profile)
          requireValue(
            Object.keys(next).some((key) => next[key] !== v.profile[key]),
            '档案未发生变化',
          )
          writeVersion(id, day, v.version + 1, next, body.source, '手动修订')
        }
        if (op === 'remember') {
          requireValue(!line(body.memory?.source, 80).startsWith('事件 · '), '请为记忆另设来源编号')
          const source = files.list(id, day)
          if (source)
            requireValue(
              !source.some((f) => f.source === line(body.memory?.source, 80)),
              '请为新记忆另设来源编号',
            )
          add(id, day, body.memory)
        }
        if (op === 'refresh') {
          const m = memories(id, day).find((m) => m.id === body.memoryId)
          requireValue(
            m?.touches.length &&
              m.half &&
              !files.list(id, day).some((f) => f.retired?.includes(m.id)),
            '只能强化已接触的经历或观点',
          )
          exec('INSERT OR IGNORE INTO persona_contacts VALUES(?,?)', m.id, day)
        }
      }
      snapshot(id, day)
      return { id }
    })
  }
  function recallAt(input) {
    record(input, ['id', 'through', 'query', 'revision'])
    checkRevision(input.revision)
    const d = detail(input.id, between(input.through, 1, clock().day))
    return { id: d.id, through: d.asOf, items: retrieve(d.memories, input.query) }
  }
  const { run: interview, start } = interviews(db, { atomic, person, detail, checkRevision })
  const study = studies(db, { atomic, checkRevision, start, interview })
  return { list, detail, mutate, sync, recallAt, interview, study, events: world.list }
}
