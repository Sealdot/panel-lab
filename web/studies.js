import { icon, portrait } from './art.js'
const $ = (id) => document.getElementById(id)
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const btn = (op, label, style = '', glyph = '', value = '') =>
  `<button type="button" data-action="${op}" data-value="${esc(value)}" class="${style}">${glyph ? icon(glyph) : ''}${esc(label)}</button>`
const date = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
const options = (items) =>
  items.map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('')
const roleName = (a) => db.people.find((p) => p.id === a)?.profile.name
let db,
  projects,
  active,
  tab = 'themes',
  events = [],
  paused = true,
  working = false,
  reportFocus,
  notice
document
  .querySelectorAll('[data-icon]')
  .forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)))
const call = async (path = '', body) => {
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
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '请刷新页面重试')
  return data
}
const study = (op, body = {}) => call('/study', { op, ...body })
const message = (text) => {
  clearTimeout(notice)
  $('status').textContent = text
  $('status').hidden = !text
  notice = setTimeout(() => ($('status').hidden = true), 5800)
}
const hash = () => location.hash.slice(1)
function nav() {
  $('summary').textContent =
    `第 ${db.day} 天　·　${db.people.filter((p) => !p.archived).length} 位可访谈角色　·　${projects.length} 个项目`
  $('projects').innerHTML = `<h3>项目记录 <span class="tag">${projects.length}</span></h3>
 <div class="rail">${projects.map((p) => `<button data-action="open" data-value="${p.id}" aria-pressed="${active?.id === p.id}"><small>D${p.day}　·　${new Date(p.created).toLocaleDateString('zh-CN')}</small><b>${esc(p.goal)}</b><span><i class="dot ${p.complete === p.participants ? 'done' : ''}"></i>${p.participants ? (p.complete === p.participants ? '访谈完成' : '已完成 ' + p.complete + ' / ' + p.participants) : '材料已撤回'}</span></button>`).join('') || '<p>创建研究后，可从这里续访和查看报告。</p>'}</div>
 <a href="/" class="studioBack">${icon('studio')} 管理角色和记忆 ${icon('arrow', 14)}</a>`
}
async function route(key = hash()) {
  ;[db, projects] = await Promise.all([call(), study('list')])
  active = null
  const id = key || projects[0]?.id || 'new'
  tab = 'themes'
  reportFocus = null
  if (id === 'events') {
    events = await call('/events')
    world()
  } else if (projects.some((p) => p.id === id)) {
    active = await study('read', { id })
    report()
  } else design()
  history.replaceState(null, '', '#' + (active?.id || (id === 'events' ? 'events' : 'new')))
  nav()
}
function participants(world = false) {
  const people = db.people.filter((p) => !p.archived)
  return `<div class="pick"><div class="row"><h3>${world ? '选择受众' : '访谈对象'} <span class="tag" id="selectedCount">0</span></h3>${btn('choose', world ? '选择同渠道' : '选择前三位', 'bare compact')}</div>
 <input id="query" type="search" placeholder="搜索名字或岗位" aria-label="筛选角色">
 <div class="roster">${people.map(({ profile: p, id, attitude, demo }) => `<label class="person" data-channel="${esc(p.channel)}"><input type="checkbox" name="ids" value="${id}">${portrait(p.avatar, 38)}<span><b>${esc(p.name)}${demo ? '<small> · 示例</small>' : ''}</b><small>${esc(p.role)} · ${world ? esc(p.channel) : esc(attitude)}</small></span></label>`).join('') || '<a href="/">请先在工作台创建角色</a>'}</div>
 <small>最多 ${world ? 50 : 12} 位。${world ? '只有关注该渠道且在阅读日活跃的角色能收到消息。' : '开访时会同时锁定所有人的档案、经历与态度。'}</small></div>`
}
function selected() {
  return [...document.querySelectorAll('.person input:checked')].map((i) => i.value)
}
function count() {
  const n = selected().length
  if ($('compose')?.elements.consent) $('compose').elements.consent.checked = false
  $('selectedCount').textContent = n
  if ($('budget')) $('budget').textContent = `已选 ${n} 人 · 预计 ${n * 4} 轮，最多 ${n * 5} 次提问`
}
function roster() {
  $('query').oninput = () =>
    document
      .querySelectorAll('.person')
      .forEach(
        (el) =>
          (el.hidden = !el.innerText.toLowerCase().includes($('query').value.trim().toLowerCase())),
      )
  document.querySelectorAll('.person input').forEach((el) => (el.onchange = count))
  count()
}
function design() {
  const model = db.model
  $('content').innerHTML = `<form id="compose" class="panel">
 <div class="intro"><div class="eyebrow">${icon('msg')} 深度访谈</div><h2>这次研究想弄清什么？</h2><p>先回忆经历，再追问原因。所有访谈单独进行，最终报告按角色归纳证据。</p></div>
 <div class="two"><section class="fields">
 <div class="row"><h3>研究设计</h3>${btn('example', '填入示例', 'bare compact', 'spark')}</div>
 <label>研究主题<input name="goal" required maxlength="100" placeholder="例如，跨工具同步时的权限顾虑"></label>
 <label>末轮展示的方案（可选）<textarea name="stimulus" rows="3" maxlength="500" placeholder="前 3 轮不展示，避免影响自发回忆"></textarea></label>
 <label>额外关注的关键词（可选）<input name="topics" maxlength="126" placeholder="最多 6 个，逗号分隔。只用于整理报告"></label>
 <label>访谈方式<select name="mode">${options([['local', '离线规则 · 无模型调用'], ...(model ? [['model', (model.local ? '本机 AI · ' : '大模型 · ') + model.name]] : [])])}</select></label>
 ${model ? `<label hidden class="permission" id="allow"><input type="checkbox" name="consent">同意${model.local ? '本机模型处理' : '将本项目资料发送至 ' + esc(model.endpoint) + ' 处理，可能产生费用'}。提纲生成只使用主题。开访后逐人处理档案字段、认知状态、相关记忆、问答与方案。</label>` : ''}
 <div class="row">${btn('outline', '生成访谈提纲', 'light compact', 'spark')}<small>可逐题调整</small></div>
 <div id="guide"></div>
 </section>${participants()}</div>
 <div class="bottom"><small id="budget"></small><button class="primary" type="submit">${icon('play')} 开始研究</button></div>
 </form>`
  roster()
  const form = $('compose'),
    f = form.elements
  for (const field of [f.goal, f.stimulus, f.mode])
    field.oninput = () => {
      $('guide').replaceChildren()
      if (f.consent) {
        f.consent.checked = false
        $('allow').hidden = f.mode.value !== 'model'
        f.consent.required = f.mode.value === 'model'
      }
    }
  form.onsubmit = (e) => {
    e.preventDefault()
    guard(async () => {
      if (!selected().length) throw new Error('请至少选择一位角色')
      if (!f.q0) {
        await outline()
        return message('请核对提纲，再点击开始研究')
      }
      active = await study('create', {
        ...spec(),
        revision: db.revision,
        topics: f.topics.value,
        ids: selected(),
        guide: [f.q0.value, f.q1.value, f.q2.value],
      })
      history.replaceState(null, '', '#' + active.id)
      projects = await study('list')
      nav()
      await run()
    })
  }
}
function spec() {
  const f = $('compose').elements
  return {
    goal: f.goal.value,
    stimulus: f.stimulus.value,
    mode: f.mode.value,
    consent: !!f.consent?.checked,
  }
}
async function outline() {
  const before = spec()
  if (!before.goal.trim()) throw new Error('请填写研究主题')
  const { guide, used } = await study('outline', before)
  if (JSON.stringify(before) !== JSON.stringify(spec())) return
  $('guide').innerHTML =
    `<small>${used === undefined ? '按主题编排' : '模型建议 ' + used + ' 题，其余按规则编排'} · 请检查问法是否中立</small>${guide.map((q, i) => `${i === 1 ? '<div class="adaptive">↳ 02　根据第一轮的回答动态追问</div>' : ''}<label><b>0${[1, 3, 4][i]}　${['具体经历', '判断依据', before.stimulus ? '方案反应' : '后续选择'][i]}</b><textarea name="q${i}" rows="2" maxlength="220" required>${esc(q)}</textarea></label>`).join('')}`
  $('guide').scrollIntoView({ block: 'nearest' })
}
async function run(single = false) {
  paused = false
  try {
    do {
      report()
      const last = active
      active = await study('step', { id: last.id, cursor: last.cursor })
    } while (!paused && active.next && !single)
  } catch (error) {
    try {
      active = await study('read', { id: active.id })
    } catch {
      await route('new')
    }
    throw error
  } finally {
    paused = true
    if (active) {
      projects = await study('list')
      nav()
      report()
    }
  }
}
function source(e) {
  return [e.basis, e.source, e.number ? 'L' + e.number : '', e.day ? 'D' + e.day : '', e.ref, e.cue]
    .filter(Boolean)
    .join(' · ')
}
function quote(e) {
  return `<blockquote><p>${esc(e.text)}</p><small>${esc(source(e))}</small></blockquote>`
}
const ordinal = (n) => 'P' + String(n).padStart(2, '0')
function themes(s) {
  const r = s.report,
    ins = r.summary
  if (!r.themes.length)
    return `<div class="blank">${r.answers ? '暂无可归纳的记忆依据。未知、假设和展示内容不会进入主题。' : '等待有依据的回答。'}</div>`
  return `<section class="insight"><h3>${icon('memory')}${esc(ins.title)}</h3><p>${esc(ins.body)}</p>
 ${ins.lead ? `<div class="contrast">${[ins.lead.negative, ins.lead.positive].map((e, i) => `<div><b>${i ? '正向影响' : '负向影响'} · 第 ${e.round} 轮</b>${quote(e)}</div>`).join('')}</div><small>方向来自模拟影响设定，不代表已验证的情绪或偏好。</small>` : `<p>${esc(ins.check)}</p>`}</section>
 <div class="sectionTitle"><h3>共同线索与差异</h3><small>按引用依据的关键词归类 · 每个主题按角色去重</small></div>
 <div class="themes">${r.themes
   .map(
     (g, i) => `<details ${i === 0 ? 'open' : ''}>
 <summary><b>${esc(g.label)}</b><progress max="${s.members.length}" value="${g.rows.length}"></progress><strong>${g.rows.length} 人</strong>${icon('down')}</summary>
 <div class="group">${g.rows.map((row) => `<div class="exampleRow"><div>${btn('jump', row.name, 'bare compact', 'msg', row.position)}<small>${ordinal(row.position)} · ${row.direction}</small></div><div><small>第 ${row.items[0].round} 轮</small>${quote(row.items[0])}${row.items.length > 1 ? `<details><summary>更多依据 · ${row.items.length - 1} 条</summary>${row.items.slice(1).map(quote).join('')}</details>` : ''}</div></div>`).join('')}
 <p class="validate"><b>下一步验证</b>　${esc(g.check)}</p></div></details>`,
   )
   .join('')}</div>`
}
function transcript(s) {
  const selected = s.members.find((m) => m.position === reportFocus) || s.members[0]
  if (!selected) return '<p class="blank">相关角色与访谈已撤回。</p>'
  return `<div class="members">${s.members.map((m) => btn('jump', m.name + ' · ' + m.turns.length + '/4', m === selected ? 'light compact' : 'compact', '', m.position)).join('')}</div>
 <div class="dialogues"><div class="sectionTitle"><h3>${esc(selected.name)} · ${esc(selected.attitude)}</h3><small>档案 v${selected.version} · 已尝试 ${selected.attempts}/5 次</small></div>
 ${selected.blocked ? `<p class="warning">${selected.archived ? '角色已归档，恢复后可以继续。' : '已达调用上限，保留部分结果。'}</p>` : ''}
 ${
   selected.turns
     .map(
       (t) => `<article>
 <small>第 ${t.seq} 轮 · ${['经历', '动态追问', '判断', '选择'][t.seq - 1]}</small>
 ${t.stimulus ? `<p class="validate">本轮展示　${esc(t.stimulus)}</p>` : ''}
 <h3>${esc(t.question)}</h3><p>${esc(t.answer)}</p>
 <details><summary>${esc(t.kind)}　·　${t.evidence.length} 条依据　${esc(t.render)}</summary>${t.evidence.map(quote).join('')}</details></article>`,
     )
     .join('') || '<p class="blank">等待开始访谈</p>'
 }</div>`
}

function report() {
  const s = active,
    r = s.report,
    n = s.members.length
  const running = s.members.find((m) => m.position === s.next)
  const state = !n
    ? '已撤回'
    : s.next
      ? paused
        ? '已暂停'
        : '正在访谈'
      : s.completed === n
        ? '访谈完成'
        : '部分完成'
  $('content').innerHTML = `<section class="panel report">
 <div class="intro">
 <div class="eyebrow"><i class="dot ${paused ? 'done' : 'pulse'}"></i>${state}　 /　D${s.day}　 /　${esc(s.engine)}</div>
 <h2>${esc(s.goal)}</h2>
 <div class="row line"><div class="faces">${s.members.map((m) => portrait(db.people.find((p) => p.id === m.id)?.profile.avatar || 0, 34)).join('')}<span>${s.completed} / ${n} 人完成</span></div>
 <div class="tools">${s.next ? (paused ? btn('single', '下一轮', 'compact') + btn('resume', '继续访谈', 'primary compact', 'play') : btn('pause', '本轮后暂停', 'compact')) : ''}${paused && n ? btn('export', '导出报告', 'light compact', 'save') : ''}</div></div>
 ${running ? `<div class="progress"><progress max="${n * 4}" value="${r.answers}"></progress><small>${paused ? '下一位' : '访谈中'}　${esc(running.name)} · 第 ${running.turns.length + 1} 轮</small></div>` : ''}
 </div>
 <div class="stats">${[
   [r.answers, '已完成问答'],
   [r.grounded, '有依据的角色'],
   [r.themes.length, '涉及主题'],
   [r.unknown, '未知回答'],
 ]
   .map(([num, title]) => `<div><strong>${num}</strong><small>${title}</small></div>`)
   .join('')}</div>
 ${s.removed ? `<p class="warning">已移除 ${s.removed} 位角色的会话，统计已重新计算。</p>` : ''}
 <div class="tabs">${[
   ['themes', '研究发现'],
   ['talk', '逐人访谈'],
   ['protocol', '研究设计'],
 ]
   .map(
     ([k, title]) =>
       `<button data-action="tab" data-value="${k}" aria-pressed="${k === tab}">${title}</button>`,
   )
   .join('')}</div>
 <div class="result">${tab === 'themes' ? themes(s) : tab === 'talk' ? transcript(s) : `<h3>提纲与展示顺序</h3><ol>${[s.guide[0], '根据上一轮回答与证据动态追问', ...s.guide.slice(1)].map((q) => `<li>${esc(q)}</li>`).join('')}</ol><p>末轮展示　${esc(s.stimulus || '无')}</p><p>额外关键词　${esc(s.topics?.join('、') || '无')}</p><p>每人最多 5 次尝试，成功回答 4 轮即结束。无后台模型调用。</p>`}</div>
 <div class="bottom"><small>模拟研究 · 关联主题仅用于形成假设。请回到原文核对，不能推算真实比例。</small>${paused ? btn('delete', '删除项目', 'bare compact danger') : ''}</div>
 </section>`
}
function markdown(s) {
  const clean = (t) =>
    String(t ?? '')
      .replace(/\s+/g, ' ')
      .replace(/([\\`*_\[\]#<>{}()!|~])/g, '\\$1')
  const out = [
    '# ' + clean(s.goal),
    '',
    '模拟研究，不能作为真人引语或总体比例。导出包含所选材料片段，请妥善保管。',
    `D${s.day} · ${clean(s.engine)} · ${s.completed}/${s.members.length} 人完成 · ${s.report.answers} 轮 · ${s.report.unknown} 次未知 · ${s.removed} 人已移除`,
    '',
    '## 研究设计',
    '',
    ...[s.guide[0], '依据首轮回答动态追问', ...s.guide.slice(1)].map(
      (q, i) => i + 1 + '. ' + clean(q),
    ),
    '',
    '末轮展示　' + clean(s.stimulus || '无'),
    '额外关键词　' + clean(s.topics?.join('、') || '无'),
    '',
    '## 共同线索与差异',
    '',
    '按引用依据关键词编码。相同主题按角色去重，不计入研究假设、研究员展示和未知回答。',
  ]
  const ins = s.report.summary
  if (ins) {
    out.push('', '**' + clean(ins.title) + '**', clean(ins.body))
    if (ins.lead)
      for (const e of [ins.lead.negative, ins.lead.positive])
        out.push(
          '- ' +
            (e.impact < 0 ? '负向' : '正向') +
            '影响 · 第 ' +
            e.round +
            ' 轮　' +
            clean(e.text) +
            '　（' +
            clean(source(e)) +
            '）',
        )
    out.push('', '影响方向来自模拟设定，须用真人研究验证。')
  }
  for (const g of s.report.themes) {
    out.push('', '### ' + g.label + ' · ' + g.rows.length + ' 人', '')
    for (const row of g.rows)
      for (const e of row.items)
        out.push(
          '- ' +
            ordinal(row.position) +
            ' ' +
            clean(row.name) +
            ' · ' +
            row.direction +
            ' · 第 ' +
            e.round +
            ' 轮　' +
            clean(e.text) +
            '　（' +
            clean(source(e)) +
            '）',
        )
    out.push('', '建议验证　' + g.check)
  }
  out.push('', '## 逐人访谈')
  for (const m of s.members) {
    out.push(
      '',
      '### ' +
        ordinal(m.position) +
        ' ' +
        clean(m.name) +
        ' · 档案 v' +
        m.version +
        ' · ' +
        m.attitude,
      '',
    )
    for (const t of m.turns) {
      out.push(
        '',
        '**第 ' + t.seq + ' 轮**　' + clean(t.question),
        '',
        clean(t.answer) + '　（' + t.kind + ' ' + clean(t.render) + '）',
        '',
      )
      for (const e of t.evidence) out.push('- ' + clean(source(e)) + '　' + clean(e.text))
    }
  }
  return out.join('\n')
}
function world() {
  $('content').innerHTML = `<form class="panel" id="eventForm">
 <div class="intro"><div class="eyebrow">${icon('calendar')} 世界事件</div><h2>安排一次信息接触</h2><p>手动录入经过核对的公开消息或情景假设。模拟消息从排期日开始等待合适的阅读时机。</p></div>
 <div class="two"><section class="fields">
 <div class="row"><h3>来源与内容</h3>${btn('sample', '填入虚构示例', 'bare compact', 'spark')}</div>
 <label>来源编号或短链接<input name="source" required maxlength="72" placeholder="例如 NEWS-016"></label>
 <label>事件实际日期<input name="date" type="date" required max="${date()}" value="${date()}"></label>
 <label>向角色展示的消息<textarea name="title" rows="3" maxlength="380" required></textarea></label>
 <div class="pair"><label>传播渠道<select name="channel">${options(['团队交流', '行业社区', '产品公告', '邮件简报'].map((v) => [v, v]))}</select></label>
 <label>延后天数<input name="delay" type="number" min="1" max="30" value="1" required></label></div>
 <label>影响假设<select name="impact">${options([
   [0, '中性 · 只记录'],
   [-1, '负向'],
   [-2, '强负向'],
   [1, '正向'],
   [2, '强正向'],
 ])}</select></label>
 <label class="permission"><input type="checkbox" required name="approved">我已核对来源和内容，同意作为模拟消息排期。影响方向为研究假设。</label></section>
 ${participants(true)}</div><div class="bottom"><small>不联网采集。需在角色工作台推进时间，半衰期为 7 天。</small><button class="primary" type="submit">${icon('calendar')} 加入排期</button></div></form>
 <div class="panel ledger"><div class="row"><h2>接触记录</h2><a href="/" class="bare">回工作台推进时间 →</a></div>
 ${
   events
     .map(
       (
         e,
       ) => `<article><small>${esc(e.source)}　·　${e.date}　·　${e.channel}　·　最早 D${e.added + e.delay}</small>
 <h3>${esc(e.title)}</h3><p>已接触 ${e.audience.filter((a) => a.first).length} / ${e.audience.length}　仍记得 ${e.audience.filter((a) => a.remembered).length}　·　影响 ${e.impact}</p>
 <details><summary>逐人核对</summary>${e.audience.map((a) => `<p>${esc(roleName(a.id))}　${a.first ? 'D' + a.first + ' 接触 · ' + (a.remembered ? '记得' : '已淡忘') : '等待排期或渠道匹配'}</p>`).join('')}
 ${btn('withdraw', '撤回事件', 'bare compact danger', '', e.id)}</details></article>`,
     )
     .join('') || '<p class="blank">还没有发布的事件</p>'
 }</div>`
  roster()
  const form = $('eventForm'),
    f = form.elements
  form.oninput = (e) => {
    if (e.target !== f.approved) f.approved.checked = false
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    guard(async () => {
      const event = {
        ...Object.fromEntries(new FormData(form)),
        ids: selected(),
        delay: +f.delay.value,
        impact: +f.impact.value,
        approved: f.approved.checked,
      }
      await call('', { op: 'publish', revision: db.revision, event })
      await route('events')
      $('content').querySelector('.ledger').scrollIntoView({ block: 'nearest' })
      message('已排期，推进模拟日期后可查看实际接触')
    })
  }
}
function confirmRemoval(id) {
  const event = events.find((e) => e.id === id),
    dialog = $('confirm')
  const label = event ? event.source : active.goal
  dialog.innerHTML = `<form class="content"><h2>${event ? '撤回事件' : '删除项目'} · ${esc(label)}</h2>
 <p>${event ? '删除全部关联消息，重算快照，并清除已接触角色从首次收到消息之日起的访谈，包括项目回答。' : '将永久删除本项目和专属访谈，保留角色、记忆及其他项目。'}已导出的文件需另行处理。</p>
 <label>请完整输入${event ? '来源编号' : '研究主题'}确认<input required name="confirmation" autocomplete="off"></label>
 <div class="tools">${btn('cancel', '取消')}<button type="submit" class="danger">确认删除</button></div></form>`
  dialog.showModal()
  const form = dialog.querySelector('form')
  const input = form.elements.confirmation
  input.oninput = () => input.setCustomValidity('')
  form.onsubmit = (e) => {
    e.preventDefault()
    if (input.value.trim() !== label) {
      input.setCustomValidity('内容不匹配')
      return input.reportValidity()
    }
    dialog.close()
    guard(async () => {
      if (event) await call('', { op: 'unpublish', revision: db.revision, id, confirm: label })
      else await study('delete', { id: active.id, confirm: active.id })
      await route(event ? 'events' : '')
    })
  }
}
async function guard(fn) {
  if (working) return
  working = true
  message('')
  document.body.setAttribute('aria-busy', 'true')
  try {
    await fn()
  } catch (e) {
    message(e.message)
  } finally {
    working = false
    document.body.removeAttribute('aria-busy')
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-action]')
  if (!b) return
  const { action, value } = b.dataset
  if (action === 'pause') {
    paused = true
    b.disabled = true
    b.textContent = '暂停中…'
    return
  }
  guard(async () => {
    if (['new', 'open', 'events'].includes(action)) return route(action === 'open' ? value : action)
    if (action === 'example') {
      const f = $('compose').elements
      f.goal.value = '团队跨工具同步'
      f.stimulus.value = '先限定在单个项目内同步，并保留一份可恢复的本地备份。'
      f.goal.oninput()
    }
    if (action === 'sample') {
      const f = $('eventForm').elements
      f.source.value = 'DEMO-NEWS-' + (events.length + 1)
      f.title.value = '团队试用了可以按项目设置同步范围的新版本，支持恢复上一次配置。'
      f.approved.checked = false
    }
    if (action === 'choose') {
      const channel = $('eventForm')?.elements.channel.value
      let n = 0
      document
        .querySelectorAll('.person')
        .forEach(
          (l) =>
            (l.querySelector('input').checked =
              !l.hidden &&
              (!channel || channel === l.dataset.channel) &&
              ++n <= (channel ? 50 : 3)),
        )
      if (channel) $('eventForm').elements.approved.checked = false
      count()
    }
    if (action === 'outline') return outline()
    if (action === 'resume' || action === 'single') return run(action === 'single')
    if (action === 'delete' || action === 'withdraw') return confirmRemoval(value)
    if (action === 'cancel') return $('confirm').close()
    if (action === 'jump' || action === 'tab') {
      active = await study('read', { id: active.id })
      if (action === 'jump') reportFocus = +value
      tab = action === 'jump' ? 'talk' : value
      report()
      if (action === 'jump')
        document.querySelector('.members')?.scrollIntoView({ block: 'nearest' })
    }
    if (action === 'export') {
      active = await study('read', { id: active.id })
      report()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(
        new Blob([markdown(active)], { type: 'text/markdown;charset=utf-8' }),
      )
      a.download = 'panel-lab-' + active.id.slice(0, 8) + '.md'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1500)
    }
  })
})
guard(() => route())
