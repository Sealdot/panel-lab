// The browser preview and the persisted experiment use this same pure module.
export const version = '0.1.0'
export const modes = ['broadcast', 'direct', 'shuffle', 'network']
export const names = ['规则同步发布', '数据权限说明', '竞品免费方案']
export const eventIds = ['launch', 'review', 'rival']
export const defaults = { seed: 42, media: 25, relay: 35, half: 7, review: true, rival: true }
export const code = (id) => 'P' + String(id + 1).padStart(3, '0')

export function ensure(ok, message) {
  if (!ok) throw new Error(message)
}
export function fields(obj, keys) {
  ensure(obj && typeof obj === 'object' && !Array.isArray(obj), 'Expected an object')
  ensure(
    Object.keys(obj).every((k) => keys.includes(k)),
    'Unexpected field',
  )
}
export const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max
export const ref = (s) => typeof s === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9:._/-]{0,119}$/.test(s)

export function validate(s) {
  fields(s, ['study', 'days', 'events', 'profiles', ...Object.keys(defaults)])
  ensure(ref(s.study) && integer(s.seed, 1, 2147483647), 'Invalid study or seed')
  ensure(integer(s.days, 1, 90) && integer(s.half, 1, 90), 'Days and half-life must be 1..90')
  ensure(integer(s.relay, 0, 100) && integer(s.media, 0, 100), 'Percent must be 0..100')
  ensure(typeof s.rival === 'boolean' && typeof s.review === 'boolean', 'Expected boolean switches')
  ensure(Array.isArray(s.events) && s.events.length === 3, 'Supply three event slots')
  s.events.forEach((ev, i) => {
    fields(ev, ['id', 'day', 'known', 'approved', 'reference'])
    ensure(
      ev.id === eventIds[i] && integer(ev.day, 1, 90) && integer(ev.known, 1, 90),
      'Duplicate, missing or invalid event',
    )
    ensure(typeof ev.approved === 'boolean' && ref(ev.reference), 'Check approval and reference')
  })
  ensure(Array.isArray(s.profiles) && s.profiles.length <= 2000, 'Check profiles')
  const seen = new Set()
  for (const attr of s.profiles) {
    fields(attr, ['person', 'field', 'value', 'basis', 'reference'])
    const { person, field, value, basis, reference } = attr
    ensure(integer(person, 1, 500) && ref(reference), 'Check persona or reference')
    ensure(['assumed', 'inferred', 'observed'].includes(basis), 'Unknown evidence type')
    ensure(!seen.has(person + ':' + field), 'Resolve conflicting persona fields first')
    seen.add(person + ':' + field)
    if (['pain', 'attention'].includes(field))
      ensure(Number.isFinite(value) && value >= 0 && value <= 1, 'Invalid weight')
    else
      ensure(
        ['sensitive', 'multi'].includes(field) && typeof value === 'boolean',
        'Unsupported attribute',
      )
    if (basis === 'observed')
      ensure(!reference.startsWith('synthetic:'), 'Synthetic evidence cannot be observed')
  }
  return s
}

// Addressed random draws prevent an extra decision shifting every later draw.
function random(...values) {
  let n = 0x811c9dc5
  for (const v of values) n = Math.imul(n ^ v, 16777619)
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function panel(s, mode, u) {
  const people = Array.from({ length: 500 }, (_, id) => {
    const team = Math.floor(id / 10),
      slot = id % 10
    const peers = [
      team * 10 + ((slot + 1) % 10),
      team * 10 + ((slot + 4) % 10),
      team * 10 + (slot >= 2 ? slot % 2 : slot + 5),
      ((team + 1 + Math.floor(u(2, id) * 49)) % 50) * 10 + Math.floor(u(3, id) * 10),
    ]
    return {
      id,
      team,
      role: slot < 2 ? '负责人' : '开发者',
      multi: u(4, team) < 0.62,
      pain: u(5, id),
      sensitive: u(6, team) < 0.56,
      attention: 0.35 + 0.65 * u(7, id),
      peers: [...new Set(peers)],
      evidence: [],
      first: [null, null, null],
      memory: [0, 0, 0],
      lastSeen: [null, null, null],
      history: [],
      contacts: [],
    }
  })
  for (const attr of s.profiles) {
    const p = people[attr.person - 1]
    p[attr.field] = attr.value
    p.evidence.push({ ...attr })
  }
  if (mode === 'shuffle') {
    const perm = people.map((p) => p.id).sort((a, b) => u(10, a) - u(10, b))
    const links = people.map((p) => p.peers.map((q) => perm[q]))
    links.forEach((peers, i) => {
      people[perm[i]].peers = peers
    })
  }
  return people
}

function decide(p) {
  const [launch, review, rival] = p.memory
  if (!p.first[0]) return '未接触发布'
  if (launch < 0.25) return '已淡忘'
  if (!p.multi) return '仅用单一工具'
  if (p.pain < 0.38) return '当前痛点弱'
  if (p.sensitive && review < 0.25) return '待了解数据权限'
  if (rival >= 0.25 && p.pain < 0.76) return '优先对比免费方案'
  return '愿意进一步了解'
}

export function run(spec, mode = 'network', trace = false) {
  const s = validate(spec)
  ensure(modes.includes(mode), 'Unknown mode')
  const u = (...args) => random(s.seed, ...args)
  const people = panel(s, mode, u)
  const start = s.events.map((ev, i) =>
    ev.approved && [true, s.review, s.rival][i] ? Math.max(ev.day, ev.known) : Infinity,
  )
  let inbox = new Map()
  const totals = []
  for (let day = 1; day <= s.days; day++) {
    const next = new Map()
    const groups = Array.from({ length: 50 }, () => [0, 0])
    for (const p of people) {
      // Derive from the last contact so exactly two half-lives stays at 0.25.
      p.memory = p.lastSeen.map((last) => (last === null ? 0 : 2 ** (-(day - last) / s.half)))
      for (let e = 0; e < 3; e++) {
        const age = day - start[e]
        if (age < 0) continue
        const media =
          mode === 'broadcast'
            ? age === 0
            : age < 3 && u(8, p.id, e, day) < (s.media / 100) * p.attention * [1, 0.55, 0.3][age]
        const key = p.id * 3 + e
        if (!media && !inbox.has(key)) continue
        const from = media ? -1 : inbox.get(key)
        p.lastSeen[e] = day
        p.memory[e] = 1
        if (trace)
          p.contacts.push({
            day,
            event: eventIds[e],
            via: media ? 'media' : code(from),
            first: !p.first[e],
            reference: s.events[e].reference,
            kind: 'simulated',
          })
        if (!p.first[e]) {
          p.first[e] = { day, from }
          if (mode === 'network' || mode === 'shuffle')
            for (const q of p.peers) {
              const k = q * 3 + e
              if (!next.has(k) && u(9, p.id, e, q) < (s.relay / 100) * people[q].attention)
                next.set(k, p.id)
            }
        }
      }
      p.reason = decide(p)
      p.ready = p.reason === '愿意进一步了解'
      if (p.ready) groups[p.team][p.role === '负责人' ? 0 : 1]++
      if (trace) {
        const [launch, review, rival] = p.memory
        p.history.push({ day, reason: p.reason, launch, review, rival })
      }
    }
    inbox = next
    totals.push({
      day,
      reached: people.filter((p) => p.first[0]).length,
      peer: people.filter((p) => p.first[0]?.from >= 0).length,
      active: people.filter((p) => p.memory[0] >= 0.25).length,
      ready: people.filter((p) => p.ready).length,
      teams: groups.filter((g) => g[0] >= 1 && g[1] >= 2).length,
    })
  }
  return { people, totals }
}

export const compare = (spec) =>
  Object.fromEntries(modes.map((mode) => [mode, run(spec, mode).totals]))
