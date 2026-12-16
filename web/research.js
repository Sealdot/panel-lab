import { icon, portrait } from './art.js'

const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const $ = (id) => document.getElementById(id)
const button = (key, text, glyph = '', style = '', data = '') =>
  `<button type="button" data-do="${key}" data-value="${esc(data)}" class="${style}">${glyph ? icon(glyph) : ''}${esc(text)}</button>`
const options = (items, value) =>
  items
    .map((x) => {
      const [key, label] = Array.isArray(x) ? x : [x, x]
      return `<option value="${esc(key)}" ${key === value ? 'selected' : ''}>${esc(label)}</option>`
    })
    .join('')
const localDay = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
const textField = (title, name, value, max, required = false) =>
  `<label>${title}<input name="${name}" value="${esc(value)}" maxlength="${max}" ${required ? 'required' : ''}></label>`
const titles = { role: '岗位', context: '工作场景', goal: '核心目标', concern: '主要顾虑' }

function engine(model, interview = false) {
  return `<label>${interview ? '应答方式' : '提取方式'}<select name="mode">${options([['local', interview ? '离线 · 依据重组' : '离线 · 逐行摘录'], ...(model ? [['model', (model.local ? '本机 AI' : '大模型') + ' · ' + model.name]] : [])], 'local')}</select></label>
 ${model ? `<label id="allow" class="check hint" hidden><input type="checkbox" name="consent">${model.local ? '允许本机模型处理' : '允许发送至 ' + esc(model.endpoint) + ' 的模型处理'}${interview ? '本次会话的档案字段、当日可回忆的相关记录、态度、历轮问答与展示内容。' : '筛选后的材料行，仅用于本次提取。'}</label>` : '<small>尚未配置模型，可用离线规则。详见操作指南。</small>'}`
}
function bindMode() {
  if (!$('allow')) return
  const form = $('researchForm').elements
  form.mode.onchange = () => {
    const use = form.mode.value === 'model'
    $('allow').hidden = !use
    form.consent.required = use
    form.consent.checked = false
  }
  form.mode.onchange()
}

export function openResearch({ kind, db, d, api, onCreated }) {
  const el = $('research')
  const append = kind === 'append'
  const existing = append ? d.versions[0].profile : null
  let pending = false,
    active = {},
    packet,
    previous,
    savedInput = null
  const send = (op, fields = {}) => api('/interview', { op, id: d.id, ...fields })
  function message(e) {
    if (!el.open || !$('problem')) return
    $('problem').hidden = false
    $('problem').textContent = e.message
  }
  function screen(title, subtitle, content, foot = '', wide = false) {
    el.className = 'research' + (wide ? ' wide' : '')
    el.innerHTML = `<form id="researchForm">
   <div class="researchHead"><div><h2 id="researchTitle">${esc(title)}</h2><small>${esc(subtitle)}</small></div>
   <button type="button" data-do="close" aria-label="关闭" class="bare">${icon('close', 20)}</button></div>
   <div class="researchBody">${content}</div>
   <p role="alert" id="problem" hidden></p>
   ${foot ? `<footer>${foot}</footer>` : ''}
   </form>`
    if (!el.open) el.showModal()
    el.scrollTop = 0
    const form = $('researchForm')
    form.onsubmit = (e) => {
      e.preventDefault()
      execute(() => active.save?.(Object.fromEntries(new FormData(form))))
    }
  }
  function submit(label, ico = 'arrow') {
    return `<button class="primary" type="submit">${esc(label)}${icon(ico)}</button>`
  }
  async function execute(task) {
    if (pending) return
    pending = true
    const form = $('researchForm')
    if (form) {
      $('problem').hidden = true
      form.setAttribute('aria-busy', 'true')
    }
    try {
      await task()
    } catch (e) {
      message(e)
    } finally {
      pending = false
      form?.removeAttribute('aria-busy')
    }
  }
  el.oncancel = (e) => {
    if (pending) e.preventDefault()
  }
  el.onclose = () => {
    el.replaceChildren()
    el.onclick = null
    el.oncancel = null
  }
  el.onclick = (e) => {
    const b = e.target.closest('[data-do]')
    if (!b) return
    const action = b.dataset.do
    if (action === 'close' && !pending) {
      el.close()
      return
    }
    execute(() => active[action]?.(b.dataset.value))
  }

  function intake() {
    const filled = previous || {}
    screen(
      append ? '追加材料 · ' + existing.name : '从材料创建角色',
      '01 / 02　导入单人资料 · 复核后才保存',
      `<div class="rGrid">
  <div class="rColumn">
   <div class="row"><h3>${icon('file')}原始材料</h3>${!append || d.evidence.demo ? button('example', append ? '试用回访示例' : '试用虚构示例', 'spark', 'bare compact') : ''}</div>
   <label class="drop">${icon('folder', 20)} 选择 TXT、Markdown 或 CSV 文件<input type="file" id="sourceFile" accept=".txt,.md,.csv"></label>
   <textarea aria-label="访谈材料" required name="text" rows="12" maxlength="30000" placeholder="粘贴脱敏访谈、工单或调研摘录，每行一条。&#10;受访者：我是……&#10;经历：上次……&#10;顾虑：我担心……">${esc(filled.text)}</textarea>
   <small>最多 80 条陈述，每条不超过 400 字。CSV 需含“原文”或 text 列。请移除姓名、联系方式及后续验证结果。</small>
  </div><div class="rColumn">
   <h3>${icon('shield')}资料范围</h3>
   ${textField('匿名来源编号', 'source', filled.source ?? '', 48, true)}
   <div class="pair"><label>材料日期<input type="date" name="date" required max="${localDay()}" value="${esc(filled.date || localDay())}"></label><label>输入格式<select name="format">${options(
     [
       ['text', '文本 / Markdown'],
       ['csv', 'CSV'],
     ],
     filled.format,
   )}</select></label></div>
   ${engine(db.model)}
   <label class="check"><input name="authorized" type="checkbox" required>我已获准使用这些材料进行模拟研究，已脱敏且只包含同一受访者的内容。</label>
   <p class="hint">${append ? '将合并到 ' + esc(existing.name) + ' 的档案中，请确认来源与原材料属于同一位受访者。' : '仅保存复核选中的摘录和档案。观察来自材料，角色的后续回答均为模拟。'}</p>
  </div></div>`,
      button('close', '取消') + submit('提取候选'),
      true,
    )
    const f = $('researchForm').elements
    f.source.placeholder = '例如 INT-017'
    f.text.oninput = () => {
      f.authorized.checked = false
      if (f.consent) f.consent.checked = false
    }
    bindMode()
    $('sourceFile').onchange = async () => {
      try {
        const file = $('sourceFile').files[0]
        if (!file) return
        if (file.size > 128000 || !/\.(txt|md|csv)$/i.test(file.name))
          throw new Error('请选择不超过 128 KB 的 TXT、MD 或 CSV 文件。')
        const value = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
        if (value.length > 30000) throw new Error('内容超过 3 万字，请先节选')
        f.text.value = value
        f.format.value = /\.csv$/i.test(file.name) ? 'csv' : 'text'
        f.authorized.checked = false
        if (f.consent) f.consent.checked = false
        if (f.source.value.startsWith('DEMO-')) f.source.value = ''
      } catch (e) {
        message(e)
      }
    }
    active = {
      example() {
        f.text.value = append
          ? '目标：把每周核对变成异常时才检查。\n经历：试用时恢复了一次旧版本，没再逐店核对。\n我习惯先在一家店试运行，再安排其他门店切换。\n做决定时我会先问同事有没有试过，再看演示。'
          : db.exampleText
        f.source.value = append ? 'DEMO-FOLLOW-' + d.materials.length : 'DEMO-01'
        f.format.value = 'text'
        f.date.value = localDay()
        f.authorized.checked = true
        if (f.consent) f.consent.checked = false
      },
      async save(values) {
        previous = values
        packet = await api('/material', {
          ...values,
          authorized: values.authorized === 'on',
          consent: values.consent === 'on',
          demo: values.source.startsWith('DEMO-') || values.text === db.exampleText,
        })
        verify()
      },
    }
  }
  function verify() {
    const { draft } = packet
    const entries = draft.entries
    const norm = (v) => v.normalize('NFKC').replace(/\s+/g, '')
    const duplicate = (e) => append && d.memories.some((m) => norm(m.text) === norm(e.text))
    const signal = (e) =>
      /决定|决策|取舍|判断/.test(e.text)
        ? '决策风格'
        : /习惯|通常|偏好|总是|倾向于/.test(e.text)
          ? '行为偏好'
          : ''

    const fieldControls = Object.entries(titles)
      .map(([key, title]) => {
        const found = entries.filter((r) => r.field === key && !duplicate(r))
        const explicit = found.length === 1 ? found[0] : null
        const choices = [
          ['0', append ? '沿用原值' : '研究假设 / 未知'],
          ...entries
            .filter((r) => !duplicate(r))
            .map((r) => [String(r.number), `L${r.number} · ${r.text.slice(0, 22)}`]),
        ]
        const select = `<select aria-label="${title}依据" name="link-${key}" data-link="${key}" required>${found.length > 1 ? '<option value="">多条候选，请裁决或选未知</option>' : ''}${options(choices, explicit ? String(explicit.number) : null)}</select>`
        return `<div class="mapped"><div class="row"><b>${title}</b>${select}</div>
    <input name="${key}" aria-label="${title}" value="${esc(explicit?.value || '')}" maxlength="${key === 'role' ? 40 : key === 'context' ? 140 : 180}" placeholder="${append ? '未指定则保留原值' : '未知可留空'}">${append ? `<div class="resolve"><small>原档案　${esc(existing[key] || '未知')}</small><label hidden id="change-${key}">两份材料有差异<select aria-label="${title}分歧" name="choice-${key}"><option value="">请选择处理方式</option><option value="keep">沿用原值，新陈述仅备查</option><option value="update">使用新陈述，旧依据留在历史</option></select></label></div>` : ''}</div>`
      })
      .join('')
    screen(
      '核对证据与档案',
      `02 / 02　${draft.source} · ${draft.date} · ${draft.engine}${draft.demo ? ' · 虚构示例' : ''}`,
      `<div class="rGrid verify"><section class="rColumn">
   <h3>${icon('memory')}保留的原文 <span class="tag">${entries.length} 条</span></h3>
   <small>已跳过 ${draft.excluded} 行，合并 ${draft.duplicates} 条重复项。取消勾选的原文不会入库。影响程度由研究者设定。</small>
   <div class="extracts">${entries
     .map(
       (r) => `<article class="excerpt">
    <label class="check"><input type="checkbox" name="keep-${r.number}" ${duplicate(r) ? 'disabled' : 'checked'}><span><b>L${r.number} ${duplicate(r) ? ' · 已有记录' : ''}${r.model ? ' · 模型定位' : ''}</b>${esc(r.text)}</span></label>
    <div class="pair"><select name="type-${r.number}" aria-label="L${r.number} 类型">${options(['事实', '观点', '经历'], r.category)}</select>
    <select name="impact-${r.number}" aria-label="L${r.number} 影响">${options(
      [
        [-2, '强负向'],
        [-1, '负向'],
        [0, '中性'],
        [1, '正向'],
        [2, '强正向'],
      ],
      0,
    )}</select><select name="cue-${r.number}" aria-label="L${r.number} 行为线索">${options([['', '不标注'], '决策风格', '行为偏好'], signal(r))}</select></div>
   </article>`,
     )
     .join('')}</div>
   </section><section class="rColumn">
   <h3>${icon('studio')}候选角色</h3>
   ${append ? '<b>' + esc(existing.name) + ' · v' + d.versions[0].version + '</b>' : textField('研究化名', 'name', '受访者 ' + draft.source.slice(0, 14), 24, true)}
   ${fieldControls}
   ${
     append
       ? '<p class="hint">仅提交已选摘录。未采纳的分歧只供研究员备查，不参与记忆或访谈。</p>'
       : `<div class="pair"><label>阅读习惯 · 假设<select name="routine">${options(['工作日', '每天', '每周三', '周末'])}</select></label>
   <label>关注渠道 · 假设<select name="channel">${options(['团队交流', '产品公告', '行业社区', '邮件简报'])}</select></label></div>
   <small>初始探索意愿为 50 分，可在建档后修改。材料经历从入库日起衰减，事实保持常驻。原文字段必须逐字匹配所选行，改写请标为假设。</small>`
   }
   <label class="check"><input name="reviewed" type="checkbox" required>我已核对保留的摘录、字段依据和冲突。</label>
   </section></div>`,
      button('back', '返回材料', 'back', 'bare push') +
        submit(append ? '确认合并' : '确认建档', 'tick'),
      true,
    )
    const f = $('researchForm').elements
    $('researchForm').onchange = (e) => {
      if (e.target !== f.reviewed) f.reviewed.checked = false
    }
    function differences(k) {
      if (!append) return
      const v = f[k].value.trim(),
        value = f['link-' + k].value
      const diff =
        value && value !== '0' && existing[k] && existing[k] !== '未知' && existing[k] !== v
      $('change-' + k).hidden = !diff
      f['choice-' + k].required = !!diff
      f['choice-' + k].value = ''
      f[k].disabled = value === '0'
    }
    for (const k of Object.keys(titles)) {
      differences(k)
      f[k].oninput = () => {
        differences(k)
        f.reviewed.checked = false
      }
    }
    const selectField = (key, n) => {
      const row = entries.find((r) => r.number === n)
      f[key].value = row ? row.value.slice(0, f[key].maxLength) : ''
    }
    $('researchForm')
      .querySelectorAll('[data-link]')
      .forEach(
        (node) =>
          (node.onchange = () => {
            if (node.value !== '0') selectField(node.dataset.link, Number(node.value))
            differences(node.dataset.link)
            f.reviewed.checked = false
          }),
      )
    for (const e of entries) {
      f['keep-' + e.number].onchange = () => {
        const on = f['keep-' + e.number].checked
        for (const key of Object.keys(titles)) {
          const sel = f['link-' + key]
          const opt = [...sel.options].find((o) => o.value === String(e.number))
          if (!opt) continue
          opt.disabled = !on
          if (!on && sel.value === String(e.number)) {
            sel.value = '0'
            f[key].value = ''
            differences(key)
          }
        }
        f.reviewed.checked = false
      }
    }
    active = {
      back: intake,
      async save(v) {
        const selected = entries
          .filter((e) => v['keep-' + e.number])
          .map((e) => ({
            number: e.number,
            category: v['type-' + e.number],
            cue: v['cue-' + e.number],
            impact: Number(v['impact-' + e.number]),
          }))
        const links = Object.fromEntries(
          Object.keys(titles).map((k) => [k, Number(v['link-' + k])]),
        )
        const profile = append
          ? {
              ...existing,
              ...Object.fromEntries(
                Object.keys(titles)
                  .filter((k) => links[k])
                  .map((k) => [k, v[k]]),
              ),
            }
          : {
              name: v.name,
              role: v.role.trim() || '未知',
              context: v.context,
              goal: v.goal,
              concern: v.concern,
              avatar: db.people.length % 8,
              routine: v.routine,
              channel: v.channel,
              openness: 50,
            }
        const result = await api('', {
          ...(append
            ? {
                op: 'append',
                id: d.id,
                samePerson: true,
                decisions: Object.fromEntries(
                  Object.keys(titles).map((k) => [k, v['choice-' + k]]),
                ),
              }
            : { op: 'import' }),
          revision: db.revision,
          review: { ...packet, profile, selected, links, reviewed: v.reviewed === 'on' },
        })
        el.close()
        await onCreated(result.id)
      },
    }
  }

  function recentTitle(s) {
    return `D${s.day} · ${new Date(s.created).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
  }
  async function lobby() {
    const history = await send('list')
    const v = d.versions[0],
      p = v.profile
    const archived = !!db.people.find((x) => x.id === d.id)?.archived
    screen(
      '深度访谈',
      `${p.name} · 截止第 ${d.asOf} 天，档案 v${v.version}`,
      `<div class="rGrid lobby">
  <section class="rColumn">
   <div class="row who">${portrait(p.avatar, 58)}<div><h2>${esc(p.name)}</h2><small>${esc(p.role)} · ${esc(d.attitude)}</small></div></div>
   <div class="hint">本次锁定 D${d.asOf} 的状态与 ${d.active} 条可回忆记录。后续新经历不进入本次会话，提问与方案展示仅保存在访谈中。</div>
   ${
     archived
       ? '<p>已归档，恢复角色后可继续访谈。</p>'
       : `${engine(db.model, true)}
   <label>本次最多尝试<select name="limit">${options(
     [3, 5, 8].map((n) => [n, n + ' 轮']),
     8,
   )}</select></label>
   <small>一次提问占一次额度，失败不自动重试。本机 AI 先检索依据再改写，缺失信息直接答未知。本地运行无接口费用，外部模型按服务商计费。</small>`
   }
  </section>
  <section class="rColumn older"><h3>${icon('clock')}历史会话</h3>
  ${
    history
      .map(
        (
          s,
        ) => `<button type="button" data-do="read" data-value="${s.id}" class="prev"><div><b>${recentTitle(s)}</b>
   <small>${s.mode === 'model' ? '模型' : '规则'} · ${s.rounds} 轮 · ${s.finished || s.attempts >= s.max_calls ? '已结束' : '可继续'}</small></div>${icon('next')}</button>`,
      )
      .join('') || '<p class="muted">暂无访谈。开始后可随时关闭，再从这里继续。</p>'
  }
  </section></div>`,
      button('close', '取消') + (archived ? '' : submit('开始访谈', 'msg')),
      true,
    )
    bindMode()
    active = {
      read: async (session) => chat(await send('read', { session })),
      save: async (v) => {
        chat(
          await send('start', {
            day: d.asOf,
            revision: db.revision,
            mode: v.mode,
            limit: Number(v.limit),
            consent: v.consent === 'on',
          }),
        )
      },
    }
  }

  function transcript(s) {
    const note = s.snapshot
    return `<section id="messages" aria-live="polite">
   <div class="dialogueDivider">D${s.day}　·　${esc(note.name)}　·　模拟访谈</div>
   ${
     s.turns.length
       ? ''
       : `<div class="welcome">${portrait(d.versions[0].profile.avatar, 72)}<h2>先听听${esc(note.name)}怎么说</h2>
   <p>先了解日常经历，第二轮起可单独展示产品或方案。</p>
   ${['最近一次让你印象深刻的工作经历是什么？', '你现在最担心的是什么？为什么？', '最近什么事情改变了你的看法？'].map((q) => button('fill', q, 'msg', 'starter', q)).join('')}</div>`
   }
   ${s.turns
     .map(
       (t) => `<div class="qa">
   <div class="prompt"><small>研究员　·　第 ${t.seq} 轮</small>${t.stimulus ? `<p class="stimulus">本轮展示　${esc(t.stimulus)}</p>` : ''}<p>${esc(t.question)}</p></div>
   <article class="answer"><div class="meta"><b>${esc(note.name)}</b><span class="tag ${t.kind === '未知' ? 'amber' : 'green'}">${esc(t.kind)}</span><small>${esc(t.render || '')}</small></div>
   <p>${esc(t.answer)}</p>
   ${t.evidence.length ? `<details class="cites"><summary>查看 ${t.evidence.length} 条回答依据</summary>${t.evidence.map((r) => `<div><small>${esc(r.ref)} · ${esc(r.basis)}${r.source ? ' · ' + esc(r.source) : ''}${r.number ? ' · L' + r.number : ''}${r.day ? ' · D' + r.day : ''}${r.strength ? ' · 强度 ' + Math.round(r.strength * 100) + '%' : ''}</small><p>${esc(r.text)}</p></div>`).join('')}</details>` : '<small>没有足够依据</small>'}
   </article></div>`,
     )
     .join('')}
  </section>`
  }
  function chat(s, warning = '') {
    const p = s.snapshot
    const closed =
      s.study ||
      s.finished ||
      s.attempts >= s.max_calls ||
      !!db.people.find((x) => x.id === d.id)?.archived
    const last = s.turns.at(-1)
    const model = s.mode === 'model' ? JSON.parse(s.provider) : null
    const session = s.id
    const reference = p.memories.slice(0, 4)
    screen(
      '深度访谈 · ' + p.name,
      `${recentTitle(s)}　/　${model ? model.name : '离线依据重组'}　/　已用 ${s.attempts} / ${s.max_calls} 次`,
      `
   <div class="room">
   <section class="conversation">
   ${transcript(s)}
   ${
     closed
       ? s.study
         ? `<a class="readOnly" href="/studies#${s.study}">在研究项目中查看进度与报告 →</a>`
         : '<div class="readOnly">本次访谈已只读，可导出记录或返回新建会话。</div>'
       : `
   <div class="composer">
   ${last ? button('fill', '建议追问　' + last.probe, 'spark', 'bare suggestion', last.probe) : ''}
   ${last ? `<details id="showcase"><summary>＋ 本轮展示方案，仅本次会话可见</summary><textarea name="stimulus" rows="2" maxlength="600" aria-label="本轮展示" placeholder="例如，新增一个可撤销的操作步骤。"></textarea></details>` : ''}
   <textarea name="question" rows="2" required maxlength="500" aria-label="访谈问题" placeholder="${last ? '继续追问具体经历、原因或取舍…' : '从最近的真实经历问起，先不提示产品名…'}"></textarea>
   <div class="row"><small>⌘ / Ctrl + Enter 发送</small>${submit('发送', 'arrow')}</div></div>`
   }
   </section>
   <aside class="rSide">
   <h3>${icon('memory')}访谈时的认知</h3>
   <div class="stateCard"><strong>${esc(p.attitude)}</strong><small>D${s.day}　·　探索意愿 ${p.score} / 100</small></div>
   <p class="muted">${p.memories.length} 条可回忆 · 档案 v${p.version}</p>
   ${reference.map((m) => `<div class="memoryRef"><small>D${m.last} · ${esc(m.category)} · ${Math.round(m.strength * 100)}%</small><p>${esc(m.text)}</p></div>`).join('')}
   <div class="hint">生成回答仅是研究假设，不能作为真人引语。回答依据可逐轮展开核对。</div>
   </aside></div>`,
      `${button('history', '会话列表', 'back', 'bare push')}${s.study ? '' : button('delete', '删除', 'trash', 'bare danger')}${button('export', '导出', 'save', 'compact')}${closed ? '' : button('finish', '结束访谈', '', 'compact')}`,
      true,
    )
    el.classList.add('chatRoom')
    $('messages').scrollTop = $('messages').scrollHeight
    const form = $('researchForm')
    const question = form.elements.question
    if (question) {
      if (savedInput) {
        question.value = savedInput.question
        if (savedInput.stimulus && form.elements.stimulus) {
          $('showcase').open = true
          form.elements.stimulus.value = savedInput.stimulus
        }
      }
      question.onkeydown = (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !e.isComposing) {
          e.preventDefault()
          form.requestSubmit()
        }
      }
    }
    savedInput = null
    if (warning) message(new Error(warning))
    active = {
      history: lobby,
      fill(value) {
        if (question) {
          question.value = value
          question.focus()
        }
      },
      async save(v) {
        const values = {
          round: s.turns.length,
          session,
          question: v.question,
          stimulus: $('showcase')?.open ? v.stimulus : '',
        }
        try {
          chat(await send('ask', values))
        } catch (e) {
          savedInput = values
          const next = await send('read', { session })
          chat(next, e.message)
        }
      },
      finish() {
        screen(
          '结束本次访谈',
          '结束后保留记录，无法继续追问。',
          '<p>如果只是暂时离开，可直接关闭访谈窗口。</p>',
          button('return', '返回') + submit('确认结束', 'tick'),
        )
        active = {
          return: () => chat(s),
          save: async () => chat(await send('finish', { session })),
        }
      },
      delete() {
        screen(
          '删除访谈记录',
          '此操作无法撤销。',
          '<p>仅删除本次会话的快照与问答，角色的原始记忆不受影响。</p>',
          button('return', '取消') + '<button type="submit" class="destructive">确认删除</button>',
        )
        active = {
          return: () => chat(s),
          save: async () => {
            await send('delete', { session, confirm: session })
            await lobby()
          },
        }
      },
      export() {
        const data = {
          format: 'panel-lab/interview/1',
          notice: '模拟研究，非真人引语',
          session,
          day: s.day,
          role: p.name,
          version: p.version,
          score: p.score,
          attitude: p.attitude,
          model: model?.name || '离线依据重组',
          turns: s.turns,
        }
        const url = URL.createObjectURL(
          new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
        )
        const a = document.createElement('a')
        a.download = 'interview-' + session.slice(0, 8) + '.json'
        a.href = url
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1500)
      },
    }
  }
  if (kind === 'material' || append) intake()
  else return lobby()
}
