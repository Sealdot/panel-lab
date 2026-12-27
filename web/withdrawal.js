import { escapeHtml as esc, icon } from './art.js'

export function eventAction(audience) {
  return audience.length && audience.every((a) => a.first == null)
    ? '取消世界事件排期'
    : '撤回世界事件'
}

function personRow(p, event, showCounts) {
  const dates = p.scheduled.map((day) => 'D' + day).join('、')
  const delivery = p.first == null ? '尚未接触' : '首次接触 D' + p.first
  const schedule = dates ? `取消 ${p.scheduled.length} 条排期（最早 ${dates}）` : ''
  const scope = event
    ? p.fromDay == null
      ? '保留全部访谈'
      : `清除 D${p.fromDay} 起的访谈，保留此前访谈`
    : `清除全部访谈（自 D${p.fromDay} 建档起）`
  const timing = event && p.first != null ? `原排期最早 D${p.earliest} · ` : ''
  return `<li><div><b>${esc(p.name)}</b><span>${timing}${delivery}</span></div>
    <p>${schedule ? schedule + ' · ' : ''}${scope}</p>
    ${showCounts ? `<small>清除 ${p.interviews} 场访谈 · ${p.projectAnswers} 条项目回答</small>` : ''}</li>`
}

export function withdrawalView({ op, source, people, projects, totals: t }) {
  const event = op === 'unpublish'
  const title = event ? eventAction(people) : '撤回来源 · ' + people[0].name
  const pending = event && !t.memories && t.scheduled > 0
  const reason = !event
    ? '即使尚未接触，也会清除该角色全部访谈。移除同源记忆、接触和排期，重算快照。保留档案与其他角色。'
    : pending
      ? '所有角色均未接触，保留全部访谈和项目回答。'
      : !people.length
        ? '此事件已无关联角色，仅移除事件记录。'
        : '移除事件消息与接触记录，重算快照。按每位角色的首次接触日清除当天及以后的访谈。未接触的角色只取消排期。'
  let action
  if (pending) action = '确认取消排期'
  else if (event) action = t.interviews ? '撤回事件并清除访谈' : '确认撤回世界事件'
  else action = t.interviews ? '撤回来源并清除全部访谈' : '确认撤回来源'
  const loss = `清除 ${t.interviews} 场访谈 · ${t.projectAnswers} 条项目回答`
  const projectRows = projects
    .map((p) =>
      `<li><div><b>D${p.day} · ${esc(p.goal)}</b><span>清除 ${p.interviews} 场访谈 · ${p.answers} 条回答</span></div></li>`,
    )
    .join('')
  const content = `<p>${event ? '事件来源编号' : '记忆来源'}　<b>${esc(source)}</b></p>
    <div class="impactSummary ${t.interviews || t.memories ? 'loss' : ''}">
      <strong>${pending ? '仅取消 ' + t.scheduled + ' 条排期' : '将' + loss}</strong>
      <p>${reason}</p>
      ${pending ? `<p>${loss}</p>` : ''}
      ${t.interviews ? `<p>其中普通访谈 ${t.interviews - t.projectInterviews} 场，项目访谈 ${t.projectInterviews} 场。</p>` : ''}
    </div>
    <section><h3>${people.length} 位角色 · ${t.scheduled} 条待接收排期 · ${t.memories} 条记忆</h3>
      <ul>${people.map((p) => personRow(p, event, people.length > 1)).join('')}</ul>
    </section>
    ${projects.length ? `<section><h3>受影响的项目 · ${projects.length} 个</h3><ul>${projectRows}</ul>
      <small>项目会保留，报告按剩余回答重新计算。</small></section>` : '<p>受影响的项目 · 0 个</p>'}
    ${!event && source.startsWith('事件 · ') ? '<p>如需按事件撤回，请到<a href="/studies#events">世界事件</a>核对全部受众。</p>' : ''}
    <p>操作无法撤销，已导出的文件和备份不会同步删除。</p>`
  return { title, action, content }
}

// Keep the confirmation tied to the exact preview shown, including after a conflict.
export function openWithdrawal(dialog, api, input, onSuccess) {
  const event = input.op === 'unpublish'
  dialog.setAttribute('aria-labelledby', 'dialog-title')
  dialog.innerHTML = `<form class="withdrawal">
    <div class="row"><h2 id="dialog-title">正在核对撤回影响…</h2>
      <button type="button" class="bare icon-only" aria-label="关闭" autofocus>${icon('close')}</button></div>
    <div class="content">
      <div class="impact"></div>
      ${event ? '<label hidden>请完整输入来源编号确认<input required name="confirmation" autocomplete="off"></label>' : ''}
      <p role="alert" class="danger" hidden></p>
    </div>
    <footer><button type="button">取消</button><button type="button" class="retry" hidden>重新预览</button>
      <button type="submit" class="destructive" hidden></button></footer>
  </form>`
  const form = dialog.querySelector('form')
  const title = form.querySelector('h2')
  const impact = form.querySelector('.impact')
  const alert = form.querySelector('[role="alert"]')
  const retry = form.querySelector('.retry')
  const submit = form.querySelector('[type="submit"]')
  const confirmation = form.elements.confirmation
  for (const b of form.querySelectorAll('[type="button"]')) b.onclick = () => dialog.close()
  retry.onclick = async () => {
    retry.disabled = true
    try {
      const { revision } = await api()
      if (!current()) return
      dialog.close()
      openWithdrawal(dialog, api, { ...input, revision }, onSuccess)
    } catch (error) {
      if (current()) problem(error)
    }
  }
  if (confirmation) confirmation.oninput = () => confirmation.setCustomValidity('')
  dialog.showModal()
  let preview
  const current = () => dialog.open && dialog.contains(form)
  function problem(error) {
    retry.hidden = !preview
    preview = null
    impact.replaceChildren()
    submit.hidden = true
    if (confirmation) confirmation.closest('label').hidden = true
    alert.textContent = error.message
    alert.hidden = false
    alert.scrollIntoView({ block: 'nearest' })
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (!current() || !preview || submit.disabled) return
    const body = { ...input, previewToken: preview.previewToken }
    if (event) {
      if (confirmation.value.trim() !== preview.source) {
        confirmation.setCustomValidity('来源编号不匹配')
        return confirmation.reportValidity()
      }
      body.confirm = confirmation.value.trim()
    }
    submit.disabled = true
    try {
      await api('', body)
    } catch (error) {
      if (current()) problem(error)
      return
    }
    if (current()) dialog.close()
    await onSuccess(preview)
  }
  async function loadPreview() {
    const data = await api('/withdrawal-preview', input)
    if (!current()) return
    const view = withdrawalView(data)
    title.textContent = view.title
    impact.innerHTML = view.content
    submit.textContent = view.action
    submit.hidden = false
    if (confirmation) confirmation.closest('label').hidden = false
    preview = data
    dialog.scrollTop = 0
  }
  loadPreview().catch((error) => {
    if (!current()) return
    title.textContent = '无法预览撤回影响'
    problem(error)
  })
}
