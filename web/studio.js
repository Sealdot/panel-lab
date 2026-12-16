import { openResearch } from './research.js'
import { icon, portrait } from './art.js'
const $ = (id) => document.getElementById(id)
const html = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const info = (text, css = '') => `<span class="tag ${css}">${html(text)}</span>`
const btn = (action, text, ico = '', css = '', data = '') =>
  `<button type="button" class="${css}" data-act="${action}" data-key="${html(data)}" aria-label="${html(text)}">${ico ? icon(ico) : ''}${html(text)}</button>`
const weekday = (day) => '周' + '一二三四五六日'[(day - 1) % 7]
const modal = $('modal')
let db,
  selected,
  detail,
  view = 'memory',
  memoryFilter = '全部',
  epoch = 0,
  noticeTimer,
  busy = false
let draft,
  from,
  description = '',
  variant = 0,
  openRevision,
  modelMode = 'local'
document
  .querySelectorAll('[data-icon]')
  .forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon, 18)))
function notice(s) {
  clearTimeout(noticeTimer)
  $('notice').hidden = false
  $('notice').textContent = s
  noticeTimer = setTimeout(() => ($('notice').hidden = true), 3700)
}
function error(e) {
  if (modal.open && $('error')) {
    $('error').textContent = e.message
    $('error').hidden = false
    $('error').scrollIntoView({ block: 'nearest' })
  } else notice(e.message)
}
async function api(path = '', body) {
  const res = await fetch(
    '/api/studio' + path,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {},
  )
  const result = await res.json()
  if (!res.ok) throw new Error(result.error)
  return result
}
function people() {
  const scope = $('scope').value,
    term = $('search').value.trim().toLowerCase()
  return db.people.filter(
    (p) =>
      (scope === 'archive' ? p.archived : !p.archived) &&
      (scope !== 'mine' || !p.demo) &&
      (scope !== 'demo' || p.demo) &&
      (p.profile.name + ' ' + p.profile.role).toLowerCase().includes(term),
  )
}
function directory() {
  const rows = people()
  $('count').textContent = rows.length
  $('list').innerHTML =
    rows
      .map(
        ({ profile: p, id, active, archived, demo }) =>
          `<button class="entry" data-act="select" data-key="${id}" aria-pressed="${selected === id}">${portrait(p.avatar, 43)}<span class="entry-text"><b>${html(p.name)}</b><small>${html(p.role)}</small></span>${selected === id ? icon('next', 16) : ''}</button>`,
      )
      .join('') || '<p class="blank">此筛选下暂无角色</p>'
}
function resetView() {
  view = 'memory'
  memoryFilter = '全部'
}
async function select(id, day) {
  const ticket = ++epoch
  selected = id
  directory()
  $('focus').setAttribute('aria-busy', 'true')
  if (!id) {
    sessionStorage.removeItem('studio-person')
    detail = null
    $('focus').innerHTML =
      `<div class="panel empty">${icon('studio', 36)}<h2>${$('search').value ? '没有匹配的角色' : '还没有角色'}</h2><p>可调整筛选，或从一段描述开始。</p>${btn('new', '创建角色', 'plus', 'primary')}</div>`
    $('focus').removeAttribute('aria-busy')
    return
  }
  try {
    const next = await api('/' + id + (day ? '?day=' + day : ''))
    if (epoch !== ticket) return
    if (next.revision !== db.revision) return load(id)
    detail = next
    render()
    if (!day) sessionStorage.setItem('studio-person', id)
  } catch (e) {
    if (epoch === ticket) {
      detail = null
      $('focus').innerHTML =
        `<div class="panel empty"><p>${html(e.message)}</p>${btn('reload', '重新加载', 'reload')}</div>`
    }
  } finally {
    if (epoch === ticket) $('focus').removeAttribute('aria-busy')
  }
}
async function load(prefer = selected) {
  const ticket = ++epoch
  const data = await api()
  if (ticket !== epoch) return
  db = data
  $('import').disabled = $('advance').disabled = $('create').disabled = false
  $('advance').innerHTML = icon('clock') + `第 ${db.day} 天 · ${weekday(db.day)}` + icon('down', 14)
  $('summary').textContent =
    `${db.people.filter((p) => !p.archived).length} 个活跃角色　/　${db.people.reduce((n, p) => n + (!p.archived ? p.active : 0), 0)} 条可回忆记录　/　${db.auto ? '按日自动推进' : '手动推进时间'}`
  const rows = people()
  await select(rows.find((p) => p.id === prefer)?.id ?? rows[0]?.id)
}
async function change(op, body, message, after) {
  if (busy) return
  busy = true
  const button = modal.querySelector('button[type=submit]')
  if (button) button.disabled = true
  try {
    const response = await api('', {
      op,
      revision: modal.open ? openRevision : db.revision,
      ...body,
    })
    if (modal.open) modal.close()
    if (after) after()
    await load(response.id ?? selected)
    notice(message)
  } finally {
    busy = false
    if (button) button.disabled = false
  }
}
function graph(data) {
  const rows = data.slice(-21)
  const x = (i) => 8 + (i * 244) / Math.max(1, rows.length - 1),
    y = (n) => 78 - n * 0.69
  const points = rows.map((v, i) => x(i) + ',' + y(v.score))
  const last = rows.length - 1
  return `<svg viewBox="0 0 260 90" class="graph" role="img" aria-label="近期探索意愿变化，从 ${rows[0].score} 到 ${rows[last].score}">
 <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#54b69e" stop-opacity=".29"/><stop offset="100%" stop-color="#54b69e" stop-opacity=".02"/></linearGradient></defs>
 <path d="M8 9H252M8 43.5H252M8 78H252" fill="none" stroke="#d7e3df" stroke-dasharray="3 4"/>
 <path d="M8 80 L${points.join(' ')} L${x(last)} 80Z" fill="url(#fade)"/>
 <polyline points="${points.join(' ')}" fill="none" stroke="#087c68" stroke-width="2.25" stroke-linejoin="round"/>
 ${rows.map((r, i) => `<circle cx="${x(i)}" cy="${y(r.score)}" r="${i === last ? 4.6 : 2.5}" fill="${i === last ? '#116656' : 'white'}" stroke="#087662" stroke-width="1.5"><title>第 ${r.day} 天 · ${r.score}</title></circle>`).join('')}</svg>
 <div class="ends"><small>D${rows[0].day}</small><small>${last ? 'D' + rows[last].day : '初始快照'}</small></div>`
}
function tracking(hist) {
  const d = detail,
    prev = d.history.at(-2),
    delta = prev ? d.score - prev.score : 0
  const drivers = d.drivers.map((item) => ({
    ...item,
    text: d.memories.find((m) => m.id === item.id)?.text,
  }))
  const selectedDrivers = [
    drivers[0],
    drivers.find((item) => item.weight * drivers[0].weight < 0),
  ].filter(Boolean)
  return `<aside class="side">
 <section class="panel mood">
 <div class="row"><h3>${icon('chart')}探索意愿</h3>${btn('formula', '计算说明', 'info', 'bare tiny')}</div>
 <div class="score"><b>${d.score}</b><small>/ 100</small>${info(d.attitude, 'green')}</div>
 <small>${prev ? '较 D' + prev.day + ' ' + (delta > 0 ? '+' : '') + delta + ' 分' : '根据初始档案和已知经历计算'} · 模拟值</small>
 ${graph(d.history)}
 <div class="rule"></div><h4>主要影响</h4>
 ${selectedDrivers.map((v) => `<div class="driver"><b class="${v.weight < 0 ? 'minus' : 'plus'}">${v.weight < 0 ? '−' : '+'}</b><p>${html(v.text)}</p></div>`).join('') || '<p>暂时没有影响意愿的记忆，沿用档案中的初始值。</p>'}
 </section>
 ${
   hist || d.archived
     ? ''
     : `<section class="panel queue">
 <div class="row"><h3>${icon('calendar')}接收日程</h3>${btn('schedule', '安排', 'plus', 'bare tiny')}</div>
 ${d.pending.map((m) => `<div class="planned"><small>${m.due > d.asOf ? '最早 D' + m.due : '等待渠道开放'} · ${html(m.via)}</small><p>${html(m.text)}</p><div class="row"><small>${html(m.source)}</small>${btn('revoke', '撤回', '', 'bare tiny', m.id)}</div></div>`).join('') || '<p class="muted">暂无待接收的消息。可为这个角色安排一次未来接触。</p>'}
 <small>${html(d.versions[0].profile.routine)}查看${html(d.versions[0].profile.channel)} · 未接收不计入记忆</small></section>`
 }
 </aside>`
}
function memoryList(readOnly) {
  const all = detail.memories
  const rows = all.filter(
    (m) =>
      memoryFilter === '全部' ||
      m.category === memoryFilter ||
      (memoryFilter === '已淡忘' && !m.remembered),
  )
  return `<div class="row filters"><div class="chips">${['全部', '事实', '经历', '观点', '已淡忘'].map((t) => `<button aria-pressed="${t === memoryFilter}" data-act="filter" data-key="${t}">${t}</button>`).join('')}</div>
 <div class="buttons">${btn('recall', '检索记忆', 'search', 'compact find')}${readOnly ? '' : btn('remember', '添加记忆', 'plus', 'light compact')}</div></div>
 ${
   rows
     .map((m) => {
       const css = { 事实: 'blue', 经历: 'green', 观点: 'amber' }[m.category]
       const strength = m.half ? Math.round(m.strength * 100) : 100
       return `<article class="memo ${m.remembered ? '' : 'faded'}">
 <div class="row"><div class="meta"><b>D${m.last}</b>${info(m.category, css)}${m.cue ? info(m.cue) : ''}<small>${html(m.basis)} · ${html(m.source)}${m.number ? ' · L' + m.number : ''}</small></div>
 <div class="meter">${m.retired ? '已被更新' : m.half ? `<progress max="100" value="${strength}" aria-label="记忆强度"></progress>${m.remembered ? strength + '%' : '已淡忘'}` : icon('pin', 14) + '常驻'}</div></div>
 <p>${html(m.text)}</p>
 <details><summary>${html(m.via)} · 接触 ${m.touches.length} 次</summary>
 <small>接触于 ${m.touches.map((t) => 'D' + t).join('、')}　${m.half ? '半衰期 ' + m.half + ' 天' : '固定事实'}　影响 ${['强负向', '负向', '中性', '正向', '强正向'][m.impact + 2]}</small>
 <div class="buttons">${!readOnly && !m.retired && m.half && m.last !== detail.asOf ? btn('refresh', '再次接触', 'reload', 'compact', m.id) : ''}
 ${(!readOnly || detail.archived) && !m.number ? btn('revoke', '撤回来源', '', 'bare danger compact', m.id) : ''}</div>
 </details></article>`
     })
     .join('') ||
   `<div class="blank">${all.length ? '此类别暂无记录' : '还没有记忆。记录一件经历，观察角色如何变化。'}</div>`
 }`
}
function escSource(e) {
  return `${e.demo ? '虚构示例' : '已复核材料'} · ${html(e.source)} · ${e.date} · ${html(e.engine)}。展开各字段依据可核对原文。来源只代表陈述记录，未独立认证。`
}
function profileView() {
  const d = detail,
    v = d.versions[0],
    p = v.profile
  return `<div class="pad"><h3>角色档案 ${info('v' + v.version)}</h3><dl>
 ${[
   ['稳定 ID', d.id],
   ['使用场景', p.context],
   ['核心目标', p.goal],
   ['主要顾虑', p.concern],
   ['阅读习惯', p.routine + ' · ' + p.channel],
   ['初始意愿', p.openness + ' / 100'],
   ['档案来源', v.method + ' · ' + v.source],
 ]
   .map(([k, val]) => `<dt>${k}</dt><dd>${html(val || '未知')}</dd>`)
   .join('')}</dl>
 <p class="hint">${d.evidence ? escSource(d.evidence) : '档案字段均为研究假设。以下保留每次提交的原始版本，观察记录请单独写入记忆。'}</p>
 ${
   d.evidence
     ? `<section class="origins"><div class="row"><h3>材料记录 · ${d.materials.length} 份</h3>${!d.archived && d.asOf === db.day ? btn('append', '追加材料', 'plus', 'light compact') : ''}</div>
 ${d.materials
   .map(
     (
       f,
       i,
     ) => `<details><summary>v${f.version}　${html(f.source)} · ${f.date} · ${Object.keys(f.numbers).length} 条记忆</summary>
 ${Object.entries(f.decisions || {})
   .map(
     ([k, ch]) =>
       `<p>${{ context: '场景', role: '岗位', goal: '目标', concern: '顾虑' }[k]} · ${ch === 'keep' ? '沿用原值' : '采用新材料'}</p>`,
   )
   .join('')}
 ${(f.archived || []).map((a) => `<p>仅备查 · L${a.number}　${html(a.text)}</p>`).join('')}
 ${i && v.version === f.version && d.asOf === db.day && !d.archived ? btn('undo', '撤回这次追加', 'trash', 'bare danger compact') : ''}</details>`,
   )
   .join('')}
 <h3>决策风格与行为偏好</h3>${
   d.memories
     .filter((m) => m.cue && m.remembered)
     .map(
       (m) =>
         `<p>${info(m.cue)}　${html(m.text)} <small>${html(m.source)} · L${m.number}</small></p>`,
     )
     .join('') || '<small>尚无可回忆的线索。复核时可为原句添加标注。</small>'
 }</section>`
     : ''
 }
 <details><summary>各字段依据</summary><dl>${Object.entries({
   name: '化名',
   role: '岗位',
   context: '使用场景',
   goal: '核心目标',
   concern: '主要顾虑',
   channel: '渠道',
   routine: '阅读习惯',
   openness: '初始意愿',
   avatar: '头像',
 })
   .map(([key, label]) => {
     const source = d.origins[key]
     return `<dt>${label}</dt><dd>D${source.day} · v${source.version} · ${html(source.method)} · ${html(source.source)} · ${html(source.basis)}${source.number ? `<p>L${source.number}　${html(source.quote)}</p>` : ''}</dd>`
   })
   .join('')}</dl></details><h3>版本记录</h3>
 ${d.versions
   .map(
     (
       old,
     ) => `<details><summary>D${old.day} · v${old.version}　${html(old.method)} · ${html(old.source)}</summary>
 <p>${[old.profile.name, old.profile.role, old.profile.context, old.profile.goal, old.profile.concern, old.profile.channel, old.profile.routine, '初始意愿 ' + old.profile.openness].filter(Boolean).map(html).join(' · ')}</p></details>`,
   )
   .join('')}</div>`
}
function historyView() {
  const d = detail
  return `<div class="pad"><h3>逐日快照</h3><p class="muted">每天保留当日最新状态。选择某一天回看当时的档案和记忆。</p>${[
    ...d.history,
  ]
    .reverse()
    .map((h, i) => {
      const prev = d.history[d.history.length - 2 - i]
      const events = d.memories.filter((m) => m.touches.includes(h.day))
      const cause =
        [
          !prev ? '创建档案' : h.version !== prev.version ? '更新档案' : '',
          prev && h.day - prev.day > 1 ? '结束归档' : '',
          events.length ? '接触 ' + events.length + ' 条记录' : '',
        ]
          .filter(Boolean)
          .join(' · ') || '时间推移'
      return `<button class="snapshot" data-act="past" data-key="${h.day}"><b>D${h.day}</b><span>${cause}<small>${h.attitude} · ${h.active} 条可回忆</small></span><strong>${h.score}</strong>${icon('next', 15)}</button>`
    })
    .join('')}</div>`
}
function render() {
  if (!detail) return
  const d = detail,
    p = d.versions[0].profile,
    hist = d.asOf !== db.people.find((p) => p.id === d.id)?.asOf,
    locked = hist || !!d.archived
  $('focus').innerHTML =
    `${hist ? `<div class="historic">只读回看 · 第 ${d.asOf} 天 ${btn('present', '回到最新', 'reload', 'compact')}</div>` : ''}
 <section class="panel identity">
 ${portrait(p.avatar, 86)}
 <div class="bio"><div class="name"><h2>${html(p.name)}</h2>${info(d.archived ? '已归档' : d.evidence ? (d.evidence.demo ? '材料示例' : '材料角色') : d.demo ? '示例角色' : '自建角色', d.demo ? '' : 'green')}</div>
 <div class="sub">${html(p.role)}${p.context ? '　·　' + html(p.context) : ''}</div><p>${html(p.goal || '尚未设定目标')}</p></div>
 <div class="buttons">${btn('interview', d.archived ? '访谈记录' : '深度访谈', 'msg', 'primary compact interviewStart')}${hist ? '' : d.archived ? btn('restore', '恢复', 'reload', 'compact') : btn('edit', '编辑档案', 'edit', 'compact')}
 ${hist ? '' : btn('more', '更多', 'more', 'compact icon-only')}</div></section>
 <div class="bodygrid">
 <section class="panel notes">
 <div class="tabs">${[
   ['memory', '长期记忆', d.memories.length],
   ['profile', '角色档案'],
   ['history', '演进轨迹'],
 ]
   .map(
     ([k, t, n]) =>
       `<button data-act="tab" data-key="${k}" aria-pressed="${view === k}">${t}${n !== undefined ? `<small>${n}</small>` : ''}</button>`,
   )
   .join('')}</div>
 ${view === 'memory' ? memoryList(locked) : view === 'profile' ? profileView() : historyView()}
 </section>${tracking(hist)}</div>`
}

const field = (label, name, value = '', max = 80, required = true) =>
  `<label>${label}<input name="${name}" value="${html(value)}" maxlength="${max}" ${required ? 'required' : ''}></label>`
const area = (label, name, value = '', max = 180, required = false) =>
  `<label>${label}<textarea name="${name}" maxlength="${max}" rows="${max >= 400 ? 4 : 2}" ${required ? 'required' : ''}>${html(value)}</textarea></label>`
const choice = (label, name, values, selected) =>
  `<label>${label}<select name="${name}">${values
    .map((v) => {
      const [key, text] = Array.isArray(v) ? v : [v, v]
      return `<option value="${html(key)}" ${key === selected ? 'selected' : ''}>${html(text)}</option>`
    })
    .join('')}</select></label>`
const number = (label, name, value, min, max) =>
  `<label>${label}<input required type="number" name="${name}" min="${min}" max="${max}" value="${value}"></label>`
const channels = ['团队交流', '产品公告', '行业社区', '邮件简报']
const periods = ['每天', '工作日', '每周三', '周末']
function dialog(title, content, label, submit, extra = '', danger = false) {
  openRevision = db?.revision
  modal.innerHTML = `<form id="editor">
 <div class="row"><h2 id="dialog-title">${html(title)}</h2>${btn('cancel', '关闭', 'close', 'bare icon-only')}</div>
 <div class="content">${content}</div>
 <p id="error" role="alert" hidden></p>
 ${label ? `<footer>${extra}${btn('cancel', '取消')}<button class="${danger ? 'destructive' : 'primary'}" type="submit">${html(label)}</button></footer>` : ''}</form>`
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
  $('editor').onsubmit = async (event) => {
    event.preventDefault()
    if (busy || !submit) return
    try {
      await submit(Object.fromEntries(new FormData(event.currentTarget)))
    } catch (e) {
      error(e)
    }
  }
}
function build() {
  const option = db.model
    ? [
        ['local', '本地建议 · 离线'],
        ['model', '大模型 · ' + db.model.name],
      ]
    : [['local', '本地建议 · 离线']]
  dialog(
    '创建角色',
    `<p>描述研究对象的岗位、工作场景和需求。生成的档案可逐项修改，确认后才会入库。</p>
 ${area('角色描述', 'brief', description, 500, true)}
 <div class="row">${btn('sample', '填入示例', 'spark', 'bare tiny')}<small>不要输入真实身份或订单信息</small></div>
 ${choice('生成方式', 'mode', option, modelMode)}
 <p id="local-hint" class="hint">本地文本分类器会推荐一个岗位模板。可用“目标：…”和“顾虑：…”指定内容。${db.model ? '' : '尚未配置大模型。'}</p>
 <label id="consent" class="check" hidden><input type="checkbox" name="consent">允许将本次角色描述发送到 ${html(db.model?.endpoint)}，不会附带已有档案和记忆。</label>`,
    '生成候选档案',
    async (values) => {
      description = values.brief
      modelMode = values.mode
      const form = $('editor')
      busy = true
      const submit = form.querySelector('[type=submit]')
      submit.disabled = true
      submit.textContent = '生成中…'
      try {
        const result = await api('/draft', {
          brief: description,
          variant: variant++,
          mode: modelMode,
          consent: values.consent === 'on',
        })
        if (modal.open && $('editor') === form) {
          draft = result.profile
          from = result.method
          profileForm(false, result.reason)
        }
      } finally {
        busy = false
        submit.disabled = false
        submit.textContent = '生成候选档案'
      }
    },
    btn('manual', '手动填写', '', 'bare push'),
  )
  const form = $('editor')
  const mode = form.elements.mode
  mode.onchange = () => {
    $('consent').hidden = mode.value !== 'model'
    $('local-hint').hidden = mode.value === 'model'
    form.elements.consent.required = mode.value === 'model'
  }
  mode.onchange()
  form.elements.brief.placeholder =
    '例如，一名每周三阅读邮件简报的研发负责人，关心团队权限和跨工具协作。'
  form.elements.brief.focus()
}
function profileForm(edit, note) {
  const p = draft
  dialog(
    edit ? '编辑档案' : from === '手动创建' ? '手动创建角色' : '确认候选档案',
    `
 <p class="hint">${html(note || '档案只保存模拟假设，未知信息可留空。修改后保留原档案版本。')}</p>
 <fieldset><legend>头像</legend><div class="avatars">${Array.from({ length: 8 }, (_, i) => `<label><input type="radio" name="avatar" value="${i}" aria-label="头像 ${i + 1}" ${p.avatar === i ? 'checked' : ''}>${portrait(i, 46)}</label>`).join('')}</div></fieldset>
 <div class="pair">${field('化名', 'name', p.name, 24)}${field('岗位', 'role', p.role, 40)}</div>
 ${field('使用场景（可选）', 'context', p.context, 140, false)}
 ${area('核心目标（可选）', 'goal', p.goal)}
 ${area('主要顾虑（可选）', 'concern', p.concern)}
 <div class="pair">${choice('阅读习惯', 'routine', periods, p.routine)}${choice('关注渠道', 'channel', channels, p.channel)}</div>
 <div class="pair">${number('初始探索意愿 0–100', 'openness', p.openness, 0, 100)}${field('假设来源或修订依据', 'source', edit ? '研究员修订' : from === '模型建议' ? db.model.name.slice(0, 80) : from)}</div>`,
    edit ? '保存新版本' : '确认创建',
    async ({ source, ...profile }) => {
      profile.avatar = Number(profile.avatar)
      profile.openness = Number(profile.openness)
      await change(
        edit ? 'edit' : 'create',
        edit ? { id: detail.id, profile, source } : { method: from, profile, source },
        edit ? '新档案版本已保存' : '角色已创建',
        () => {
          $('search').value = ''
          $('scope').value = 'all'
          resetView()
          if (edit) view = 'profile'
        },
      )
    },
    edit ? '' : btn('describe', '返回描述', '', 'bare push'),
  )
}
function memoryForm(plan = false) {
  const p = detail.versions[0].profile
  dialog(
    plan ? '安排消息' : '添加记忆',
    `<p>为 <b>${html(p.name)}</b> ${plan ? '安排一次模拟接触。消息仅在匹配阅读习惯和渠道时送达。' : '记录已知内容。请注明依据，模拟记录不会作为真人证据。'}</p>
 ${area(plan ? '消息内容' : '记忆内容', 'text', '', 400, true)}
 <div class="pair">${choice('类型', 'category', ['经历', '观点', '事实'], '经历')}${choice('来源性质', 'basis', ['模拟', '假设', '观察', '推断'], '模拟')}</div>
 ${field('来源标识（同一来源请保持一致）', 'source', '')}
 <div class="pair">${choice(
   '对探索意愿的影响',
   'impact',
   [
     [-2, '强负向'],
     [-1, '负向'],
     [0, '中性'],
     [1, '正向'],
     [2, '强正向'],
   ],
   0,
 )}
 ${number('记忆半衰期（天）', 'half', 7, 1, 365)}</div>
 <div class="pair">${choice('接触方式', 'via', ['直接记录', ...channels], plan ? p.channel : '直接记录')}${number('几天后生效', 'delay', plan ? 1 : 0, 0, 365)}</div>
 <p class="hint">${html(p.name)}${html(p.routine)}查看${html(p.channel)}。直接记录在指定日生效。观察只允许当日直接记录。事实不衰减。</p>`,
    '保存记录',
    async (v) => {
      const memory = {
        ...v,
        half: v.category === '事实' ? 0 : Number(v.half),
        delay: Number(v.delay),
        impact: Number(v.impact),
      }
      await change('remember', { id: detail.id, memory }, '记录已保存', resetView)
    },
  )
  const form = $('editor').elements
  form.category.onchange = () => (form.half.disabled = form.category.value === '事实')
  form.basis.onchange = () => {
    if (form.basis.value !== '模拟') form.via.value = '直接记录'
    if (form.basis.value === '观察') form.delay.value = '0'
  }
  form.text.focus()
}
function advance() {
  dialog(
    '推进工作区时间',
    `<p>当前为第 ${db.day} 天（${weekday(db.day)}）。所有使用中的角色一起前进，历史快照可在演进轨迹中查看。</p>
 <div class="buttons">${[1, 7, 30].map((n) => btn('days', '+' + n + ' 天', '', 'compact', n)).join('')}</div>
 ${number('推进天数', 'days', 1, 1, 90)}
 <div class="hint" id="target"></div>
 <div class="rule"></div><h3>按自然日演进 ${info(db.auto ? '已开启' : '已关闭')}</h3>
 <p>开启后每个 UTC 零点推进一天，服务重启时补跑。手动推进为额外模拟时间，不会调用模型。归档角色暂停接收。</p>
 ${btn('automatic', db.auto ? '关闭自动推进' : '开启自动推进', 'clock', 'compact')}`,
    '确认推进',
    (v) => change('advance', { days: Number(v.days) }, '时间已推进，已保存逐日快照', resetView),
  )
  const input = $('editor').elements.days
  input.oninput = () => {
    const target = db.day + Number(input.value)
    $('target').textContent = input.checkValidity()
      ? `将前进至第 ${target} 天（${weekday(target)}），不会覆盖过去的快照。`
      : '每次可推进 1 至 90 天。'
  }
  input.oninput()
}
function more() {
  const d = detail
  dialog(
    '管理角色',
    `<p>${html(d.versions[0].profile.name)} · 第 ${d.asOf} 天</p>
 <div class="menu">${d.evidence && !d.archived ? btn('append', '追加材料', 'plus') : ''}${d.evidence ? btn('withdraw', '撤回建档材料与衍生角色', 'trash', 'danger') : btn('copy', '复制档案，不带记忆', 'copy')}${btn('export', '导出角色与历史 JSON', 'save')}
 ${d.archived ? btn('remove', '永久删除角色', 'trash', 'danger') : btn('archive', '归档并暂停演进', 'archive')}</div>`,
  )
}
function exportPersona() {
  const { revision, ...person } = detail
  const link = document.createElement('a')
  const url = URL.createObjectURL(
    new Blob(
      [JSON.stringify({ format: 'panel-lab/studio/1', kind: 'simulation', person }, null, 2)],
      { type: 'application/json' },
    ),
  )
  link.href = url
  link.download = 'persona-' + detail.id.slice(0, 8) + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
  modal.close()
  notice('已导出该角色的模拟记录')
}
function act(action, key) {
  const id = detail?.id
  switch (action) {
    case 'cancel':
      modal.close()
      break
    case 'reload':
      modal.close()
      return load()
    case 'select':
      resetView()
      return select(key)
    case 'new':
      description = ''
      variant = 0
      modelMode = 'local'
      return build()
    case 'describe':
      return build()
    case 'sample':
      $('editor').elements.brief.value =
        '一名工作日阅读行业社区的后端开发工程师。场景：远程研发团队。目标：减少环境配置时间。顾虑：代码访问权限。'
      break
    case 'manual':
      description = $('editor').elements.brief.value
      from = '手动创建'
      draft = { avatar: 0, openness: 50 }
      return profileForm(false)
    case 'copy':
      from = '复制档案'
      description = ''
      draft = {
        ...detail.versions[0].profile,
        name: detail.versions[0].profile.name.slice(0, 20) + ' 副本',
      }
      return profileForm(false, '仅复制档案属性。新角色拥有独立 ID 和空白记忆。')
    case 'interview':
      return research('interview')
    case 'append':
      modal.close()
      return research('append')
    case 'undo':
      return dialog(
        '撤回最后一次追加',
        `<p>将移除 ${html(detail.materials.at(-1).source)}，回退对应档案版本、重算记忆并清除该角色全部访谈和项目中的回答。导出副本需另行处理。</p>${field('输入追加的来源编号', 'confirm', '', 48)}`,
        '确认撤回',
        (v) => change('undo', { id, confirm: v.confirm }, '已回退档案并重算记忆', resetView),
        '',
        true,
      )
    case 'withdraw':
      return dialog(
        '撤回建档材料',
        `<p>将永久删除来源“${html(detail.evidence.source)}”及其衍生角色、全部追加材料、记忆、快照和访谈（含研究项目内的回答）。无法恢复，外部导出和备份需另行处理。</p>${field('请输入来源编号确认', 'source', '', 48)}`,
        '确认撤回',
        (v) => change('withdraw', { id, confirm: v.source }, '已撤回来源并删除关联角色', resetView),
        '',
        true,
      )
    case 'edit':
      draft = detail.versions[0].profile
      return profileForm(true)
    case 'more':
      return more()
    case 'export':
      return exportPersona()
    case 'archive':
      return change('archive', { id }, '已归档，可在已归档列表恢复', resetView)
    case 'restore':
      return change('restore', { id }, '已恢复，在归档期间流逝的时间计入记忆衰减', () => {
        $('scope').value = 'all'
        resetView()
      })
    case 'remove':
      return dialog(
        '永久删除角色',
        `<p>将删除“${html(detail.versions[0].profile.name)}”在这个工作区的全部档案、接触记录、快照和访谈。此操作无法撤销，不影响先前导出的副本。</p>`,
        '永久删除',
        () => change('remove', { id, confirm: id }, '已删除角色', resetView),
        '',
        true,
      )
    case 'filter':
      memoryFilter = key
      return render()
    case 'tab':
      view = key
      return render()
    case 'past':
      resetView()
      return select(
        id,
        Number(key) === db.people.find((p) => p.id === id).asOf ? undefined : Number(key),
      )
    case 'present':
      resetView()
      return select(id)
    case 'remember':
    case 'schedule':
      return memoryForm(action === 'schedule')
    case 'refresh':
      return change(
        'refresh',
        { id, memoryId: Number(key) },
        '已记录再次接触，记忆强度已恢复',
        resetView,
      )
    case 'revoke': {
      const all = [...detail.memories, ...detail.pending],
        source = all.find((m) => m.id === Number(key)).source
      return dialog(
        '撤回记忆来源',
        `<p>永久移除该角色来源“${html(source)}”下的全部 ${all.filter((m) => m.source === source).length} 条记忆和排期。相关历史判断将重算，此角色已有访谈也将删除。不会清理独立档案、其他角色或此前的导出文件。</p>`,
        '撤回并重算',
        () =>
          change('revoke', { id, memoryId: Number(key) }, '已撤回并重算受影响的快照', resetView),
        '',
        true,
      )
    }
    case 'recall':
      return recallDialog()
    case 'formula':
      return dialog(
        '探索意愿如何计算',
        `<p>这是可解释的模拟分数，不代表实际购买概率。</p><div class="hint">初始值 ${detail.versions[0].profile.openness} 分，叠加当前可回忆的影响，四舍五入后限制在 0–100。</div>
 <p>正向或负向经历分别增加或减少 12 分，强影响为 24 分，乘以当前记忆强度。同一来源的同向影响只取最强一条。</p>
 <p>记忆强度每过一个半衰期减半，低于 25% 时暂不计入。再次接触恢复为 100%，固定事实不衰减。</p>
 <p>低于 30 分暂不考虑，30–49 分谨慎观望，50–69 分继续了解，70 分起愿意尝试。</p>`,
      )
    case 'days': {
      const input = $('editor').elements.days
      input.value = key
      input.oninput()
      break
    }
    case 'automatic':
      return change(
        'automatic',
        { enabled: !db.auto },
        db.auto ? '已关闭自动演进' : '已开启自动演进',
      )
  }
}
document.addEventListener('click', async (e) => {
  const button = e.target.closest('[data-act]')
  if (
    !button ||
    (busy && button.dataset.act !== 'cancel') ||
    button.closest('#focus[aria-busy=true]')
  )
    return
  try {
    await act(button.dataset.act, button.dataset.key)
  } catch (e) {
    error(e)
  }
})
function research(kind) {
  return openResearch({
    kind,
    db,
    d: detail,
    api,
    onCreated: async (id) => {
      $('scope').value = 'all'
      $('search').value = ''
      resetView()
      await load(id)
      notice('已保存所选材料，角色可以开始访谈')
    },
  })
}
$('import').onclick = () => research('material')
$('create').onclick = () => act('new')
$('advance').onclick = advance
$('local').onclick = () =>
  dialog(
    '本地工作区',
    `<p>角色、接触与快照保存在启动目录下的 SQLite 数据库，刷新页面后可继续。示例为虚构素材。请仅使用获准的脱敏资料。</p>
 <p>${db?.model ? '可选模型 ' + html(db.model.name) + '。每次需单独允许发送生成描述。' : '本地建议无需网络。启动前可设置 PANEL_AI_URL、PANEL_AI_MODEL 和可选的 PANEL_AI_KEY 启用模型生成。'}</p>
 <p>角色工作台和传播实验室目前分别保存人群，各自的实验互不影响。</p>${btn('reload', '刷新工作区', 'reload', 'compact')}`,
  )
function search() {
  if (!db || busy) return
  const rows = people()
  if (rows.some((p) => p.id === selected) && detail?.id === selected) {
    directory()
    return
  }
  resetView()
  select(rows[0]?.id)
}
$('scope').onchange = search
$('search').oninput = search
load(sessionStorage.getItem('studio-person')).catch((e) => {
  $('summary').textContent = e.message
  $('focus').innerHTML = btn('reload', '重试', 'reload')
})

function recallDialog() {
  const { id, asOf, versions } = detail
  dialog(
    '检索记忆',
    `<p>${html(versions[0].profile.name)} · 第 ${asOf} 天。仅匹配当时能回忆的原始记录。输入关键词或问题，不会增加新的接触。</p>
 ${field('想了解什么？', 'query', '', 100)}
 <div id="matches" aria-live="polite"></div>`,
    '检索',
    async ({ query }) => {
      const target = $('matches')
      const response = await api('/recall', { id, through: asOf, revision: openRevision, query })
      target.innerHTML = response.items.length
        ? `<p class="hint">找到 ${response.items.length} 条相关记录，最多显示 12 条。以下为记录原文。</p>` +
          response.items
            .map(
              (
                m,
              ) => `<section class="hit"><div class="meta"><b>D${m.last}</b>${info(m.impact === 0 ? '中性' : m.impact > 0 ? '正向' : '负向', m.impact > 0 ? 'green' : m.impact < 0 ? 'amber' : '')}<small>${Math.round(m.strength * 100)}%</small></div>
   <p>${html(m.text)}</p><small>#${m.id} · ${html(m.basis)} · ${html(m.source)}${m.number ? ' · L' + m.number : ''}</small></section>`,
            )
            .join('')
        : '<p class="hint">没有找到当前可回忆的依据。请换个关键词，或检查当日记忆是否已淡忘。</p>'
    },
  )
  const q = $('editor').elements.query
  q.placeholder = '例如，数据权限有哪些顾虑？'
  q.focus()
}
