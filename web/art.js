export const escapeHtml = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const paths = {
  plus: 'M12 5v14M5 12h14',
  next: 'm9 18 6-6-6-6',
  back: 'm15 18-6-6 6-6',
  down: 'm6 9 6 6 6-6',
  close: 'm6 6 12 12M6 18 18 6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  studio:
    'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M13 7a4 4 0 1 0-8 0 4 4 0 1 0 8 0Zm4-3a4 4 0 0 1 0 7m1 4a5 5 0 0 1 4 5',
  lab: 'M9 3h6m-5 0v6l-6 10q-1 2 2 2h12q3 0 2-2L14 9V3M7 14h10',
  archive: 'M3 4h18v5H3zM5 9v11h14V9m-9 4h4',
  edit: 'm14 6 4 4M4 20l5-1L21 7l-4-4L5 15z',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  play: 'm4 5 9 7-9 7zM18 5v14',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  tick: 'm5 12 4 4 10-10',
  save: 'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',
  spark: 'm10 3 2.3 6.8L19 12l-6.7 2.3L10 21l-2.3-6.7L1 12l6.7-2.2zM19 2v6m-3-3h6',
  memory: 'M12 3 2 8l10 5 10-5zM2 12l10 5 10-5M2 16l10 5 10-5',
  chart: 'M3 19h18M4 14l5-5 4 4 7-8m-5 0h5v5',
  calendar: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
  reload: 'M3 4v6h6M4 10a8 8 0 1 1 1 7',
  folder: 'M3 6V4h7l2 3h9v13H3z',
  pin: 'm8 3 13 13m-5-6-4 4-6-1-1 1 6 6 1-1-1-6 4-4M4 21l4-4',
  eye: 'M2 12q10-15 20 0-10 15-20 0Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  msg: 'M3 4h18v13H10l-6 4v-4H3zM7 9h10m-10 4h6',
  shield: 'M12 2 4 5v6q0 6 8 11 8-5 8-11V5zM8 12l3 3 5-6',
  file: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7m-7 4h5',
  copy: 'M8 8h12v13H8zM4 16V4h12',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5m0-9v.1',
  settings:
    'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
}
export function icon(key, size = 17) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${key === 'more' ? 4 : 1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`
}
const colors = [
  ['#bde4d9', '#18313b', '#137469', '#ffd6af'],
  ['#cfdef6', '#202a44', '#496ab0', '#eeb48f'],
  ['#f9dbbf', '#693d31', '#a53f32', '#ffdec2'],
  ['#edd9fa', '#372a42', '#7c64ab', '#e9ad86'],
  ['#d7e5cb', '#343734', '#37484e', '#d9a077'],
  ['#f5e4ab', '#2b2c37', '#e49838', '#f8c19b'],
  ['#f6dadd', '#872f3c', '#a64260', '#f1c0a0'],
  ['#b9e3e9', '#1a293c', '#186284', '#c48c65'],
]
const hair = [
  'M22 47Q13 6 54 9Q85 10 76 49L68 39Q56 39 43 24Q41 37 22 47',
  'M24 47Q15 35 25 21L21 16Q30 19 34 14L31 9Q38 13 52 9T74 21Q83 29 74 47L69 34Q56 41 35 31L30 43Z',
  'M20 52Q12 12 50 10Q85 10 80 51L71 50L66 34L65 40L48 39L43 29L41 40H30L26 53Z',
  'M22 47Q14 29 21 24Q15 11 37 12Q42 2 55 10Q70 5 74 17Q89 19 78 42L71 48L67 31Q45 40 30 33L27 49Z',
  'M24 49Q14 34 24 23Q36 5 62 12Q81 22 76 49L69 41L65 25Q53 35 31 31L29 46Z',
  'M23 52Q9 18 40 11T79 46L71 44L66 33Q43 43 35 28L28 49Z',
  'M18 47Q11 10 50 8Q87 9 80 53L71 45L66 29Q55 35 35 36L29 51Z',
  'M23 44Q15 26 28 18Q42 3 65 14Q82 20 75 46L68 40L63 30Q47 35 30 33L28 44Z',
]
export function portrait(i, size) {
  const [bg, h, shirt, skin] = colors[i]
  const long = [0, 2, 5, 6].includes(i)
  return `<svg class="portrait" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">
 <rect width="100" height="100" fill="${bg}"/>
 <g fill="${h}">${long ? '<path d="M20 39Q15 7 51 10Q80 7 80 47L83 78Q50 89 17 78Z"/>' : ''}${i === 5 ? '<circle cx="37" cy="15" r="14"/>' : ''}</g>
 <path fill="${shirt}" d="M6 107Q11 77 43 75H57Q90 78 94 107"/>
 <path fill="${skin}" d="M41 62V77Q51 91 59 77V62Z"/>
 <path fill="#80371e" opacity=".18" d="M41 65V74Q53 80 59 69V63Z"/>
 <g fill="${skin}"><ellipse cx="27" cy="50" rx="6" ry="8"/><ellipse cx="73" cy="50" rx="6" ry="8"/><path d="M26 38Q27 15 51 17Q76 17 73 43L71 54Q68 72 50 73Q31 71 29 55Z"/></g>
 <path fill="${h}" d="${hair[i]}"/>
 <g fill="none" stroke="${h}" stroke-width="2" stroke-linecap="round"><path d="M34 43q5-3 10-1m12 0q5-2 10 1M45 61q5 4 10-1"/>
 ${[1, 4, 5, 7].includes(i) ? '<circle cx="39" cy="49" r="10"/><circle cx="61" cy="49" r="10"/><path d="M49 48h2"/>' : ''}</g>
 <g fill="#292731"><ellipse cx="39" cy="49" rx="1.9" ry="2.8"/><ellipse cx="61" cy="49" rx="1.9" ry="2.8"/></g>
 <path d="M50 50l-2 6h3" stroke="#ab6549" fill="none" stroke-width="1.4"/>
 ${long ? '<g fill="#ffefa9"><circle cx="24" cy="58" r="2.5"/><circle cx="76" cy="58" r="2.5"/></g>' : ''}
 ${[0, 1, 4, 7].includes(i) ? '<path fill="#fff" d="M40 73l10 10-9 6-8-12Zm20 0L50 83l9 6 8-12Z"/>' : '<path d="M35 77q15 23 30 0" stroke="#fff" opacity=".6" stroke-width="3" fill="none"/>'}
 </svg>`
}
