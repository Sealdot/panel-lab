// Pure rules. All simulated days are one-based, with D1 a Monday.
export function requireValue(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status })
}
export function record(value, keys) {
  requireValue(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).every((k) => keys.includes(k)),
    '有不支持的字段，请检查输入',
  )
}
export function line(s, max = 100, required = true) {
  requireValue(
    typeof s === 'string' &&
      s.trim().length <= max &&
      (!required || s.trim()) &&
      !/[\x00-\x08\x0B-\x1F\x7F]/.test(s),
    '内容为空、过长或包含无效字符',
  )
  return s.trim()
}
export function between(n, min, max) {
  requireValue(Number.isSafeInteger(n) && n >= min && n <= max, `需要 ${min}–${max} 之间的整数`)
  return n
}
export function pick(x, options) {
  requireValue(options.includes(x), '无效选项')
  return x
}

export const profileFields = [
  'name',
  'role',
  'context',
  'goal',
  'concern',
  'routine',
  'channel',
  'openness',
  'avatar',
]
export const channels = ['团队交流', '产品公告', '行业社区', '邮件简报']
export const rhythms = ['每天', '工作日', '每周三', '周末']
export function validateProfile(raw) {
  record(raw, profileFields)
  return {
    name: line(raw.name, 24),
    role: line(raw.role, 40),
    context: line(raw.context, 140, false),
    goal: line(raw.goal, 180, false),
    concern: line(raw.concern, 180, false),
    routine: pick(raw.routine, rhythms),
    channel: pick(raw.channel, channels),
    openness: between(raw.openness, 0, 100),
    avatar: between(raw.avatar, 0, 7),
  }
}
export function validateMemory(raw) {
  record(raw, ['text', 'category', 'basis', 'source', 'impact', 'half', 'via', 'delay'])
  const m = {
    text: line(raw.text, 400),
    category: pick(raw.category, ['事实', '经历', '观点']),
    basis: pick(raw.basis, ['观察', '推断', '假设', '模拟']),
    source: line(raw.source, 80),
    impact: pick(raw.impact, [-2, -1, 0, 1, 2]),
    half: between(raw.half, 0, 365),
    via: pick(raw.via, ['直接记录', ...channels]),
    delay: between(raw.delay, 0, 365),
  }
  requireValue(
    m.category === '事实' ? m.half === 0 : m.half > 0,
    '事实需常驻，经历或观点需要半衰期',
  )
  requireValue(m.via === '直接记录' || m.basis === '模拟', '渠道投递仅用于模拟经历')
  requireValue(
    m.basis !== '观察' || (m.delay === 0 && !/^(示例|模拟|假设|synthetic:)/i.test(m.source)),
    '观察需提供当前独立来源',
  )
  return m
}
export function activeDay(day, routine) {
  const weekday = (day - 1) % 7
  return (
    routine === '每天' ||
    (routine === '工作日' && weekday < 5) ||
    (routine === '每周三' && weekday === 2) ||
    (routine === '周末' && weekday >= 5)
  )
}
export function available(p, m, day) {
  return (
    day >= m.due && (m.via === '直接记录' || (m.via === p.channel && activeDay(day, p.routine)))
  )
}
export function recall(m, day) {
  const touches = m.touches.filter((t) => t <= day)
  const last = touches.at(-1)
  if (last == null) return null
  const strength = m.half ? 2 ** (-(day - last) / m.half) : 1
  return { ...m, touches, last, strength, remembered: !m.retired && strength >= 0.25 }
}
// Group repeated statements from the same source. Opposing statements survive.
export function project(profile, memos, day) {
  const memories = memos
    .map((m) => recall(m, day))
    .filter(Boolean)
    .sort((a, b) => b.last - a.last || b.id - a.id)
  const bySource = new Map()
  for (const m of memories.filter((m) => m.remembered && m.impact)) {
    const key = m.source + ':' + Math.sign(m.impact)
    const weight = m.impact * 12 * m.strength
    if (Math.abs(weight) > Math.abs(bySource.get(key)?.weight ?? 0))
      bySource.set(key, { id: m.id, weight })
  }
  const drivers = [...bySource.values()].sort(
    (a, b) => Math.abs(b.weight) - Math.abs(a.weight) || b.id - a.id,
  )
  const sum = drivers.reduce((n, d) => n + d.weight, 0)
  const score = Math.round(Math.max(0, Math.min(100, profile.openness + sum)))
  const attitude =
    score >= 70 ? '愿意尝试' : score >= 50 ? '继续了解' : score >= 30 ? '谨慎观望' : '暂不考虑'
  return { memories, score, attitude, drivers, active: memories.filter((m) => m.remembered).length }
}
export const archetypes = [
  [
    '产品经理',
    '产品规划 需求 优先级 roadmap 用户反馈 协同 团队 沟通 产品经理 迭代',
    '快速对齐需求，减少跨团队的重复确认',
    '担心迁移成本和计划变动',
    '团队交流',
    '工作日',
    55,
  ],
  [
    '开发工程师',
    '开发 程序员 工程师 代码 后端 前端 全栈 git api 编程 IDE 服务端 开发者',
    '减少工具切换和重复配置，保持开发节奏',
    '在意源码访问范围和权限边界',
    '行业社区',
    '每天',
    46,
  ],
  [
    '设计师',
    '视觉 UI UX 设计 设计师 交互 原型 组件 画板 figma 创作',
    '保持设计稿和开发实现一致',
    '担心工具不兼容、文件丢失',
    '行业社区',
    '工作日',
    60,
  ],
  [
    '运营负责人',
    '运营 活动 营销 增长 渠道 投放 数据 电商 商家 复购 内容',
    '减少整理活动数据的时间',
    '需要明确的收益依据和学习计划',
    '产品公告',
    '每天',
    53,
  ],
  [
    '技术负责人',
    '技术负责人 CTO 技术管理 架构 带队 研发经理 安全 合规 审批 团队管理',
    '让团队安全地复用已验证的流程',
    '关注审计记录与组织权限',
    '邮件简报',
    '每周三',
    36,
  ],
  [
    '用户研究员',
    '研究员 调研 访谈 数据分析 用研 问卷 样本 洞察 定性 研究',
    '还原用户行为变化的原因',
    '重视证据质量和样本代表性',
    '邮件简报',
    '工作日',
    51,
  ],
  [
    '独立创作者',
    '独立创业 自由职业 撰写 写作 博主 自媒体 独立创作者 视频 剪辑 插画',
    '把零散的灵感整理成可交付的作品',
    '担心工具过于复杂和长期维护负担',
    '行业社区',
    '周末',
    62,
  ],
  [
    '客户成功经理',
    '客服 售后 客户成功 服务 客户反馈 工单 销售 支持 咨询',
    '更快跟踪客户问题和处理记录',
    '不希望重要上下文在交接时丢失',
    '团队交流',
    '每天',
    48,
  ],
]
const names = ['林知遥', '陈屿', '许棠', '周晏', '顾远', '叶澄', '宋禾', '陆川']
export function template(index) {
  const [role, , goal, concern, channel, routine, openness] = archetypes[index]
  return {
    name: names[index],
    role,
    context: '',
    goal,
    concern,
    channel,
    routine,
    openness,
    avatar: index,
  }
}
// Small, local multinomial Naive Bayes role selector. No model download.
function tokens(text) {
  return text
    .toLowerCase()
    .split(/\s+/)
    .flatMap((word) =>
      Array.from(word).flatMap((c, i) => (i ? [c, word.slice(i - 1, i + 1)] : [c])),
    )
}
const training = archetypes.map(([role, words]) => tokens(role + ' ' + words))
const vocab = new Set(training.flat())
export function suggest(description, variant = 0) {
  const brief = line(description, 500)
  const input = tokens(brief).filter((t) => vocab.has(t))
  const ranked = training.map((bag, i) => ({
    i,
    log: input.reduce(
      (s, t) => s + Math.log((1 + bag.filter((w) => w === t).length) / (vocab.size + bag.length)),
      0,
    ),
  }))
  ranked.sort((a, b) => b.log - a.log)
  const i = ranked[0].i
  const profile = template(i)
  if (!input.length)
    Object.assign(profile, { role: '待确认角色', goal: '', concern: '', openness: 50 })
  profile.avatar = (i + variant) % 8
  profile.name = names[profile.avatar]
  const schedule = rhythms.find((r) => brief.includes(r))
  if (schedule) profile.routine = schedule
  const channel = channels.find((r) => brief.includes(r))
  if (channel) profile.channel = channel
  // Only explicit, labelled excerpts are copied. Do not persist raw prompts.
  for (const [label, key, max] of [
    ['化名', 'name', 24],
    ['岗位', 'role', 40],
    ['场景', 'context', 140],
    ['目标', 'goal', 180],
    ['顾虑', 'concern', 180],
  ]) {
    const value = brief.match(new RegExp(label + '[：:]\\s*([^，。；;\\n]+)'))?.[1]
    if (value?.trim()) profile[key] = value.trim().slice(0, max)
  }
  return {
    profile: validateProfile(profile),
    method: '本地建议',
    reason: input.length
      ? '依据描述匹配岗位模板。未明确提供的属性均为假设。'
      : '未匹配到明确岗位，请补充角色资料。',
  }
}

// Access to another persona, a future contact, or a forgotten statement is
// excluded before matching. Ranking is lexical and never delegates to a model.
export function retrieve(memories, query) {
  const split = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
  const terms = new Set(
    split(line(query, 100)).flatMap((word) => {
      if (word.length === 1 || /^[a-z0-9]+$/.test(word)) return [word]
      return Array.from(word.slice(1), (_, i) => word.slice(i, i + 2))
    }),
  )
  const ranked = memories
    .filter((m) => m.remembered)
    .map((m) => {
      const text = m.text.toLowerCase()
      const matches = [...terms].filter((token) => text.includes(token)).length
      return { ...m, matches }
    })
    .filter((m) => m.matches > 0)
    .sort((a, b) => b.matches - a.matches || b.strength - a.strength || b.last - a.last)
  const result = ranked.slice(0, 12)
  const strongest = result.find((m) => m.impact)
  if (strongest) {
    const opposite = ranked.find((m) => m.impact * strongest.impact < 0)
    if (opposite && !result.includes(opposite)) result.splice(-1, 1, opposite)
  }
  return result.map(({ id, text, last, source, basis, impact, strength }) => ({
    id,
    text,
    last,
    source,
    basis,
    impact,
    strength,
  }))
}
