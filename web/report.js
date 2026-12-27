import { escapeHtml as esc, icon } from './art.js'

export const grounding =
  '“有依据”指模拟回答引用了记忆或带原文的档案字段。假设、推断、状态分数、展示内容和未知回答不计入主题。'
const counting = '按引用记录的关键词归类，每个主题按模拟角色去重。不能据此推算真人比例。'
const direction = '影响方向来自模拟设定，不代表真人态度。'
const countLabel = (g) => `引用记录涉及 ${g.rows.length} 个模拟角色（去重）`
const setting = (label) => '模拟设定 · ' + label
const effect = (e) => setting(e.impact < 0 ? '负向影响' : '正向影响')
const ordinal = (n) => 'P' + String(n).padStart(2, '0')

function source(e) {
  let label
  if (e.ref === 'S') label = '模拟状态 · 不计入主题'
  else if (e.ref.startsWith('X')) label = '研究员展示 · 不计入主题'
  else if (e.basis === '假设' || e.basis === '推断') label = '研究' + e.basis + ' · 不计入主题'
  else label = (e.ref.startsWith('P_') ? '档案来源' : '记忆来源') + ' · ' + e.basis
  return [label, e.source, e.number ? 'L' + e.number : '', e.day ? 'D' + e.day : '', e.ref, e.cue]
    .filter(Boolean)
    .join(' · ')
}
function answerLabel(t) {
  return ['模拟回答', t.kind !== '模拟回答' && t.kind, t.render].filter(Boolean).join(' · ')
}
function quote(e) {
  return `<blockquote><p>${esc(e.text)}</p><small>${esc(source(e))}</small></blockquote>`
}
function themeRow(row, btn) {
  const [first, ...more] = row.items
  return `<div class="exampleRow"><div>
    ${btn('jump', row.name, 'bare compact', 'msg', row.position)}
    <small>${ordinal(row.position)} · ${setting(row.direction)}</small></div>
    <div><small>第 ${first.round} 轮引用</small>${quote(first)}
    ${more.length ? `<details><summary>更多引用记录 · ${more.length} 条</summary>${more.map(quote).join('')}</details>` : ''}</div></div>`
}
export function themes(s, btn) {
  const r = s.report,
    ins = r.summary
  if (!r.themes.length)
    return `<div class="blank">${r.answers ? '暂无可归纳的引用记录。' : '等待模拟回答引用记忆或带原文的档案字段。'}</div>`
  return `<section class="insight"><h3>${icon('memory')}${esc(ins.title)}</h3><p>${esc(ins.body)}</p>
    ${ins.lead ? `<div class="contrast">${[ins.lead.negative, ins.lead.positive].map((e) => `<div><b>${effect(e)} · 第 ${e.round} 轮</b>${quote(e)}</div>`).join('')}</div><small>${direction}</small>` : `<p>${esc(ins.check)}</p>`}</section>
    <div class="sectionTitle"><h3>共同线索与差异</h3><small>${counting}${ins.lead ? '' : direction}</small></div>
    <div class="themes">${r.themes.map((g, i) =>
      `<details ${i === 0 ? 'open' : ''}>
        <summary><b>${esc(g.label)}</b><span>${countLabel(g)}</span>${icon('down')}</summary>
        <div class="group">${g.rows.map((row) => themeRow(row, btn)).join('')}
        <p class="validate"><b>下一步验证</b>　${esc(g.check)}</p></div></details>`,
    ).join('')}</div>`
}

export function transcript(s, reportFocus, btn) {
  const selected = s.members.find((m) => m.position === reportFocus) || s.members[0]
  if (!selected) return '<p class="blank">相关角色与访谈已撤回。</p>'
  return `<div class="members">${s.members.map((m) => btn('jump', m.name + ' · ' + m.turns.length + '/4', m === selected ? 'light compact' : 'compact', '', m.position)).join('')}</div>
 <div class="dialogues"><div class="sectionTitle"><h3>${esc(selected.name)} · 模拟状态 · ${esc(selected.attitude)}</h3><small>档案 v${selected.version} · 已尝试 ${selected.attempts}/5 次</small></div>
 ${selected.blocked ? `<p class="warning">${selected.archived ? '角色已归档，恢复后可以继续。' : '已达调用上限，保留部分结果。'}</p>` : ''}
 ${
   selected.turns
     .map(
       (t) => `<article>
 <small>第 ${t.seq} 轮 · ${['经历', '动态追问', '判断', '选择'][t.seq - 1]}</small>
 ${t.stimulus ? `<p class="validate">研究员展示　${esc(t.stimulus)}</p>` : ''}
 <h3>${esc(t.question)}</h3><p><b>${esc(answerLabel(t))}</b>　${esc(t.answer)}</p>
 <details><summary>查看本轮引用 · ${t.evidence.length} 条</summary>${t.evidence.map(quote).join('')}</details></article>`,
     )
     .join('') || '<p class="blank">等待开始访谈</p>'
 }</div>`
}

export function markdown(s) {
  const clean = (t) =>
    String(t ?? '')
      .replace(/\s+/g, ' ')
      .replace(/([\\`*_\[\]#<>{}()!|~])/g, '\\$1')
  const out = [
    '# ' + clean(s.goal),
    '',
    '模拟研究。模拟回答不能用作真人引语，研究假设仍需验证。导出包含所选材料片段，请妥善保管。',
    `D${s.day} · ${clean(s.engine)} · ${s.completed}/${s.members.length} 个模拟角色完成 · ${s.report.answers} 轮 · ${s.report.unknown} 次未知 · ${s.removed} 个角色已移除`,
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
    `有依据的模拟角色共 ${s.report.grounded} 个。${grounding}`,
    '',
    counting + direction,
  ]
  const citation = (e) => `第 ${e.round} 轮引用　${clean(e.text)}　（${clean(source(e))}）`
  const ins = s.report.summary
  if (ins) {
    out.push('', '**' + clean(ins.title) + '**', '', clean(ins.body), '')
    if (ins.lead)
      for (const e of [ins.lead.negative, ins.lead.positive])
        out.push(`- ${effect(e)} · ${citation(e)}`)
  }
  for (const g of s.report.themes) {
    out.push('', `### ${clean(g.label)} · ${countLabel(g)}`, '')
    for (const row of g.rows)
      for (const e of row.items)
        out.push(`- ${ordinal(row.position)} ${clean(row.name)} · ${setting(row.direction)} · ${citation(e)}`)
    out.push('', '建议验证　' + g.check)
  }
  out.push('', '## 逐人访谈')
  for (const m of s.members) {
    out.push('', `### ${ordinal(m.position)} ${clean(m.name)} · 档案 v${m.version} · 模拟状态 · ${clean(m.attitude)}`)
    for (const t of m.turns) {
      out.push('', '**第 ' + t.seq + ' 轮**　' + clean(t.question), '')
      if (t.stimulus) out.push('研究员展示　' + clean(t.stimulus), '')
      out.push(`**${clean(answerLabel(t))}**　${clean(t.answer)}`, '')
      for (const e of t.evidence) out.push('- ' + clean(source(e)) + '　' + clean(e.text))
    }
  }
  return out.join('\n')
}
