import * as Lab from '/engine.js'
const example = await (await fetch('/example.json')).json()
let parent = null,
  profiles = [],
  saved = []
const $ = (id) => document.getElementById(id)
const modes = ['broadcast', 'direct', 'shuffle', 'network'],
  names = ['全员同步', '仅媒体', '打乱关系', '团队传播']
const inks = ['#727c82', '#ba5c23', '#7153a5', '#007667']
const code = (n) => String(n + 1).padStart(3, '0')
let runs, params, timer
function stop() {
  clearInterval(timer)
  timer = null
  $('play').textContent = '逐日回放'
}
function reset() {
  parent = null
  profiles = []
  $('versions').value = ''
  stop()
  for (let [key, v] of Object.entries(Lab.defaults))
    if (typeof v === 'boolean') $(key).checked = v
    else $(key).value = v
  $('mode').value = 'network'
  $('day').value = 14
  $('person').value = 36
  compute()
}
function compute() {
  params = Object.fromEntries(
    Object.entries(Lab.defaults).map(([key, v]) => [
      key,
      typeof v === 'boolean' ? $(key).checked : +$(key).value,
    ]),
  )
  runs = modes.map((m) => Lab.run(current(), m, true))
  $('status').textContent =
    (parent ? '基于 ' + parent + ' · 保存会新建分支' : '未保存 · 默认使用虚构人群') +
    ' · 已设定 ' +
    profiles.length +
    ' 项个体假设'
  $('save').textContent = parent ? '保存为新分支' : '冻结当前实验'
  $('m').textContent = params.media + '%'
  $('r').textContent = params.relay + '%'
  $('h').textContent = params.half + ' 天'
  draw()
}
function plot(idx, day) {
  const w = $('plot').clientWidth,
    h = $('plot').clientHeight
  const x = (d) => 33 + ((d - 1) * (w - 49)) / 13,
    y = (n) => 13 + ((500 - n) * (h - 40)) / 500
  let a =
    '<svg role="img" aria-label="比较四种模拟下十四日累计触达人数"><g font-size="11" fill="#506e6b">'
  for (let v of [0, 100, 200, 300, 400, 500])
    a +=
      '<path stroke="#dce5e3" d="M33 ' +
      y(v) +
      ' H' +
      (w - 14) +
      '"/><text x="26" text-anchor="end" y="' +
      (y(v) + 4) +
      '">' +
      v +
      '</text>'
  for (let d of [1, 4, 7, 10, 14])
    a += '<text x="' + x(d) + '" y="' + (h - 6) + '" text-anchor="middle">D' + d + '</text>'
  a += '<path stroke="#677c85" stroke-dasharray="2 3" d="M' + x(day) + ' 6V' + y(0) + '"/>'
  for (let j of [...modes.map((_, j) => j).filter((i) => i !== idx), idx]) {
    const arr = runs[j].totals
    a +=
      '<polyline stroke-linejoin="round" stroke-linecap="round" fill="none" stroke="' +
      inks[j] +
      '" stroke-width="' +
      (j === idx ? 3 : 1.8) +
      '" stroke-dasharray="' +
      ['2 5', '6 4', '9 3 2 3', 'none'][j] +
      '" points="' +
      arr.map((v) => x(v.day) + ',' + y(v.reached)).join(' ') +
      '"/>'
    a +=
      '<circle cx="' +
      x(day) +
      '" cy="' +
      y(arr[day - 1].reached) +
      '" fill="' +
      inks[j] +
      '" r="' +
      (j === idx ? 4.6 : 2.5) +
      '"/>'
  }
  $('plot').innerHTML = a + '</g></svg>'
}
function draw() {
  const idx = modes.indexOf($('mode').value),
    day = +$('day').value
  const run = runs[idx],
    arr = runs.map((r) => r.totals[day - 1]),
    v = arr[idx]
  $('desc').textContent = names[idx] + ' · 第 ' + day + ' 天 · 种子 ' + params.seed
  $('today').textContent = '第 ' + day + ' 天'
  $('stats').innerHTML = [
    ['已接触发布', v.reached, '人'],
    ['经转告首触', v.peer, '人'],
    ['想继续了解', v.ready, '人'],
    ['达讨论门槛', v.teams, '组'],
  ]
    .map(
      ([n, z, u]) =>
        '<div class="stat"><span>' +
        n +
        '</span><div class="num">' +
        z +
        ' <small>' +
        u +
        '</small></div></div>',
    )
    .join('')
  $('legend').innerHTML = names
    .map((n, j) => '<span style="--c:' + inks[j] + '">' + n + ' ' + arr[j].reached + '</span>')
    .join('')
  plot(idx, day)
  $('how').textContent = names[idx] + ' · 14 天'
  const peak = Math.max(1, ...run.totals.map((t) => t.ready))
  $('pulses').innerHTML = run.totals
    .map(
      (t) =>
        '<div class="' +
        (day === t.day ? 'here' : '') +
        '">' +
        t.ready +
        '<i style="height:' +
        (70 * t.ready) / peak +
        'px"></i><small>' +
        t.day +
        '</small></div>',
    )
    .join('')
  const diff = arr[3].reached - arr[1].reached,
    delta = arr[3].teams - arr[2].teams
  $('compare').textContent =
    '第 ' +
    day +
    ' 天，团队传播比仅媒体多触达 ' +
    diff +
    ' 人。与打乱关系相比，达讨论门槛的团队' +
    (delta === 0 ? '数相同。' : (delta > 0 ? '多 ' : '少 ') + Math.abs(delta) + ' 组。')
  $('rows').innerHTML = arr
    .map(
      (v, j) =>
        '<tr class="' +
        (idx === j ? 'sel' : '') +
        '"><td>' +
        names[j] +
        '</td><td>' +
        v.reached +
        '</td><td>' +
        v.active +
        '</td><td>' +
        v.ready +
        '</td><td>' +
        v.teams +
        '</td></tr>',
    )
    .join('')
  const p = run.people[Math.min(500, Math.max(1, Math.floor(+$('person').value))) - 1]
  $('profile').textContent =
    'P' +
    code(p.id) +
    ' · 团队 ' +
    (p.team + 1) +
    ' · ' +
    p.role +
    ' · ' +
    (p.multi ? '多工具' : '单工具') +
    ' · ' +
    (p.sensitive ? '关注数据权限' : '常规审批')
  $('pain').value = Math.round(p.pain * 100)
  $('weight').textContent = p.pain.toFixed(2)
  if (p.evidence.length) $('profile').textContent += ' · 已应用假设'
  const cur = p.history[day - 1]
  $('state').textContent = cur.reason
  const log = []
  for (let i = 0; i < day; i++) {
    let parts = []
    p.first.forEach((f, j) => {
      if (f && f.day === i + 1)
        parts.push('从' + (f.from === -1 ? '媒体' : ' P' + code(f.from)) + ' 得知' + Lab.names[j])
    })
    for (const c of p.contacts)
      if (c.day === i + 1 && !c.first)
        parts.push(
          '再次接触' +
            Lab.names[Lab.eventIds.indexOf(c.event)] +
            '（' +
            (c.via === 'media' ? '媒体' : c.via) +
            '）',
        )
    if (i === 0 || p.history[i - 1].reason !== p.history[i].reason) parts.push(p.history[i].reason)
    if (parts.length) log.push('<li><b>D' + (i + 1) + '</b>' + parts.join(' · ') + '</li>')
  }
  $('past').innerHTML = log.join('')
  const path = []
  let q = p
  while (q.first[0] && q.first[0].day <= day) {
    path.unshift('P' + code(q.id) + ' (D' + q.first[0].day + ')')
    const from = q.first[0].from
    if (from < 0) break
    q = run.people[from]
  }
  $('trace').textContent = path.length
    ? '发布消息路径　媒体 → ' +
      path.join(' → ') +
      '　当前记忆强度 ' +
      (cur.launch * 100).toFixed(0) +
      '%'
    : '截至所选日没有发布消息记录。'
}
for (let key of Object.keys(Lab.defaults))
  $(key).addEventListener('input', () => {
    stop()
    compute()
  })
for (let key of ['mode', 'person', 'day'])
  $(key).addEventListener('input', () => {
    stop()
    draw()
  })
$('person').onchange = () => {
  $('person').value = Math.min(500, Math.max(1, Math.round(+$('person').value)))
  draw()
}
$('play').onclick = () => {
  if (timer) {
    stop()
    return
  }
  if (+$('day').value === 14) $('day').value = 1
  draw()
  $('play').textContent = '暂停回放'
  timer = setInterval(() => {
    $('day').value = +$('day').value + 1
    draw()
    if (+$('day').value >= 14) stop()
  }, 720)
}
$('reset').onclick = reset
$('export').onclick = () => {
  const rows = [
    ['mode', 'profileOverrides', ...Object.keys(params), ...Object.keys(runs[0].totals[0])],
  ]
  runs.forEach((r, j) =>
    r.totals.forEach((v) =>
      rows.push([
        modes[j],
        profiles.map((p) => p.person + '=' + p.value).join('|'),
        ...Object.values(params),
        ...Object.values(v),
      ]),
    ),
  )
  const href = URL.createObjectURL(
    new Blob([rows.map((z) => z.join(',')).join('\n')], { type: 'text/csv' }),
  )
  const a = document.createElement('a')
  a.href = href
  a.download = 'panel-lab-' + params.seed + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 1500)
}
function current() {
  return { ...example, ...params, profiles }
}
function changeProfile(remove) {
  stop()
  const person = Math.min(500, Math.max(1, Math.floor(+$('person').value)))
  profiles = profiles.filter((p) => p.person !== person)
  if (!remove)
    profiles.push({
      person,
      field: 'pain',
      value: +$('pain').value / 100,
      basis: 'assumed',
      reference: 'synthetic:slider',
    })
  compute()
}
$('pain').oninput = () => {
  $('weight').textContent = (+$('pain').value / 100).toFixed(2)
}
$('edit').onclick = () => changeProfile(false)
$('clear').onclick = () => changeProfile(true)
async function api(path, body) {
  const response = await fetch(
    '/api/runs' + path,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {},
  )
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}
async function refresh() {
  saved = await api('')
  $('versions').replaceChildren(
    new Option('默认示例', ''),
    ...saved.map((r) => new Option(r.id, r.id)),
  )
  $('versions').value = parent || ''
}
function message(e) {
  $('status').textContent = e.message
}
$('save').onclick = async () => {
  stop()
  $('save').disabled = true
  try {
    const answer = await api('', { spec: current(), parent })
    parent = answer.id
    await refresh()
    $('status').textContent = '已冻结 ' + parent + ' · 修改后保存为新分支'
    $('save').textContent = '保存为新分支'
  } catch (e) {
    message(e)
  } finally {
    $('save').disabled = false
  }
}
$('versions').onchange = async () => {
  stop()
  if (!$('versions').value) return reset()
  try {
    const result = await api('/' + $('versions').value)
    const s = result.spec
    if (
      result.engine !== Lab.version ||
      s.study !== example.study ||
      s.days !== 14 ||
      s.half > 21 ||
      s.events.some((v, i) => Object.keys(v).some((k) => v[k] !== example.events[i][k])) ||
      s.profiles.some(
        (p) => p.field !== 'pain' || p.basis !== 'assumed' || p.reference !== 'synthetic:slider',
      )
    )
      throw new Error('此版本为自定义研究，请通过命令行 show 或 trace 查看。')
    if (![...$('seed').options].some((o) => o.value === String(s.seed)))
      $('seed').add(new Option(s.seed, s.seed))
    for (const k of Object.keys(Lab.defaults))
      if (typeof s[k] === 'boolean') $(k).checked = s[k]
      else $(k).value = s[k]
    profiles = s.profiles
    parent = result.id
    compute()
    $('status').textContent = '已载入 ' + parent + ' · 可继续调整假设'
  } catch (e) {
    $('versions').value = parent || ''
    message(e)
  }
}
window.addEventListener('resize', () => draw())
reset()

await refresh().catch(message)
