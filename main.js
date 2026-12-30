import {
  themes,
  chapters,
  names,
  goalText,
  powers,
  costs,
  dirs,
  game,
  dayKey,
  play,
  par,
  col,
  row,
  loopHint,
} from './engine.js?v=2'
import { Water, ready } from './water.js?v=2'
import { WaterAudio } from './audio.js'
import { makeCard } from './card.js'
const $ = (s) => document.querySelector(s)
const pool = $('#pool'),
  sheet = $('#sheet'),
  hud = $('#hud'),
  hint = $('#hint')
const audio = new WaterAudio()
const src = (k) => 'assets/' + k + '.webp'
const img = (k, cls = '') => '<img class="' + cls + '" src="' + src(k) + '" alt="">'
const svg = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'
const petals = ['初桃', '蛋黄', '青柠', '雨滴', '紫苏', '小橘']
const action = (name, text, cls = 'btn') =>
  '<button class="' + cls + '" data-act="' + name + '">' + text + '</button>'
const flex = (...content) => '<div class="row">' + content.join('') + '</div>'
const sum = (a) => a.reduce((n, v) => n + v, 0)
const modeLabels = { story: '水庭之旅', zen: '自在模式', daily: '每日挑战' }
const toolTip = ['点一颗，炸开周围九格', '点一颗，掀起十字浪花', '点一颗，清空这种颜色']
const lessons = {
  ice: '消除冰里的果冻，敲碎薄冰',
  pearl: '消掉珍珠，或让它顺水漂到岸边',
  loop: '连起至少四颗同色果冻，再划回第一颗',
  star: '一次消除五颗，生出能炸开九格的星星',
  flower: '在睡莲旁消除两次，让花绽放',
  moves: '同一天，同一池果冻。40 步内尽量拿高分',
  color: '消掉目标颜色，其他果冻能帮你蓄力',
  pop: '轻点同色的一片，或按住拖出一串',
}
const STORE = 'bobo-garden-1'
let data = {
  stars: Array(24).fill(0),
  highs: Array(24).fill(0),
  totals: Array(6).fill(0),
  slots: {},
  mode: 'story',
  level: 1,
  zenSeason: 0,
  dailyBest: 0,
  muted: false,
}
let memoryOnly = false
try {
  const saved = JSON.parse(localStorage.getItem(STORE))
  if (saved?.stars?.length === 24 && saved?.slots && saved?.totals?.length === 6) data = saved
} catch {
  memoryOnly = true
}
function unlock() {
  return Math.min(24, 1 + data.stars.filter(Boolean).length)
}
let s,
  finishTimer,
  toastTimer,
  chapterTab = 0,
  back = 'close',
  current = '',
  lastTheme = '',
  cardURL,
  cardBlob
function season() {
  return s.mode === 'zen' ? data.zenSeason : s.mode === 'daily' ? s.day % 4 : s.chapter
}
function save() {
  data.mode = s.mode
  data.slots[s.mode === 'story' ? 's' + s.level : s.mode] = s
  if (s.mode === 'story') data.level = s.level
  try {
    localStorage.setItem(STORE, JSON.stringify(data))
  } catch {
    memoryOnly = true
  }
}
function flash(message, ms = 1800) {
  clearTimeout(toastTimer)
  $('#toast').textContent = message
  $('#toast').style.display = 'block'
  toastTimer = setTimeout(() => ($('#toast').style.display = 'none'), ms)
}
const water = new Water(pool, () => s, turn, audio, flash)
function sound() {
  const btn = $('#sound')
  if (audio.enabled === data.muted) audio.setEnabled(!data.muted)
  btn.setAttribute('aria-label', data.muted ? '开启音效' : '关闭音效')
  btn.innerHTML = svg(
    '<path d="M2 9Q2 8 3 8H6L11 4Q13 2.6 13 5V19Q13 21 11 20L6 16H3Q2 16 2 15Z"/><path d="' +
      (data.muted ? 'M16 9L22 15M22 9L16 15' : 'M16 8Q20 12 16 16M19 5Q26 12 19 19') +
      '" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>',
  )
}
function scene() {
  let theme = themes[season()]
  if (lastTheme === theme) return
  lastTheme = theme
  $('#pond').dataset.season = theme
  $('#pond').style.backgroundImage = 'url(' + src(theme) + ')'
  const leaves = ['#fcebb4', '#ffa456', '#fff', '#ffb7d0']
  $('#weather').replaceChildren()
  for (let i = 0; i < 54; i++) {
    const el = document.createElement('i')
    el.className = i < 44 ? 'fleck' : 'petal'
    el.style.cssText = 'left:' + Math.random() * 117 + '%;animation-delay:-' + Math.random() * 24 + 's;'
    if (i < 44) {
      el.style.top = Math.random() * 100 + '%'
      el.style.animationDuration = 2 + Math.random() * 5 + 's'
    } else {
      el.style.animationDuration = 13 + Math.random() * 12 + 's'
      el.style.backgroundColor = leaves[season()]
      el.style.backgroundImage = 'linear-gradient(145deg,#fff9,transparent)'
      if (season() === 2) el.style.borderRadius = '50%'
    }
    $('#weather').append(el)
  }
}
function start(mode = 'story', level = data.level, fresh = false) {
  clearTimeout(finishTimer)
  close()
  let existing = data.slots[mode === 'story' ? 's' + level : mode]
  if (mode === 'daily' && data.date !== dayKey()) {
    existing = null
    data.date = dayKey()
    data.dailyBest = 0
  }
  s = !fresh && existing?.board?.length === 49 ? existing : game(level, mode)
  water.reset()
  scene()
  paint()
  save()
  if (s.done) finish()
}
const goalIcon = (g) => (g.type === 'color' ? 'j' + g.color : g.type === 'flower' ? 'lotus' : g.type)
function goalImage(g) {
  if (g.type === 'loop')
    return svg(
      '<ellipse cx="12" cy="12" rx="8" ry="8" fill="none" stroke="#19aa93" stroke-width="4"/><circle cx="17" cy="6" r="4" fill="#fcac37"/>',
    )
  if (g.type === 'pop')
    return svg(
      '<path d="M12 1 C9 6 4 10 4 15a8 8 0 0 0 16 0C20 10 15 6 12 1Z" fill="#27b8e3"/><path d="M8 14q0 4 3 4" stroke="#dff" fill="none" stroke-width="2.7" stroke-linecap="round"/>',
    )
  if (g.type === 'moves') return ''
  return img(goalIcon(g))
}
function paint() {
  const zen = s.mode === 'zen',
    story = s.mode === 'story'
  const left = story
    ? '<small>关卡</small><b>' + s.level + '</b>'
    : zen
      ? '<b>∞</b>'
      : '<small>每日</small><b>' + String(s.day).slice(-2) + '</b>'
  const multi = s.goals.length > 1
  const percentages = s.goals.map((g) => g.n / g.total)
  const progress = zen
    ? (s.pops % 100) / 100
    : story
      ? sum(percentages) / percentages.length
      : 1 - percentages[0]
  let targets = zen
    ? '<b>自在模式</b><span>已消除 ' + s.pops + '</span>'
    : s.goals
        .map((g) => {
          const label = g.type === 'color' ? petals[g.color] : goalText[g.type]
          return (
            '<span class="gtarget" aria-label="' +
            label +
            '">' +
            goalImage(g) +
            (g.type === 'moves'
              ? '<b>还剩 ' + (g.total - g.n) + ' 步</b>'
              : (multi ? '' : '<span>' + label + '</span>') +
                '<b>' +
                g.n +
                '<i> / ' +
                g.total +
                '</i></b>') +
            '</span>'
          )
        })
        .join('')
  if (story && !multi) targets = targets.replace('<b>', '</span><span class="gtarget"><b>')
  if (s.mode === 'daily') targets += '<span>水流 ' + dirs[s.gravity] + '</span>'
  const pts =
    '<div class="points">' +
    img('star') +
    '<span><small>得分</small><b>' +
    s.score.toLocaleString('en-US') +
    '</b></span></div>'
  const limit = par(s)
  const pace = story
    ? '<span class="pace">' +
      s.moves +
      ' 步 · ' +
      (s.moves <= limit
        ? '三星 ≤ ' + limit + ' 步'
        : s.moves <= limit * 1.65
          ? '两星 ≤ ' + Math.floor(limit * 1.65) + ' 步'
          : '一星 · 不限步数') +
      '</span>'
    : ''
  hud.innerHTML =
    '<div class="level">' +
    left +
    '</div><div class="status"><div class="goal g' +
    s.goals.length +
    '">' +
    targets +
    '</div><div class="bar"><i style="width:' +
    Math.round(progress * 100) +
    '%"></i>' +
    pace +
    '</div></div>' +
    pts
  for (let btn of document.querySelectorAll(
    '.dock button[data-act="zen"],.dock button[data-act="daily"]',
  )) {
    const m = btn.dataset.act
    btn.querySelector('span').textContent = s.mode === m ? '回到主线' : modeLabels[m]
  }
  updatePower()
}
function updatePower() {
  $('#buffs').innerHTML = powers
    .map((name, i) =>
      action(
        'power' + i,
        '<span class="coin">' +
          img(['wand', 'wave', 'rainbow'][i]) +
          '<b>' +
          (s.charges[i] || Math.round((s.meter[i] / costs[i]) * 100) + '%') +
          '</b></span>' +
          name,
        (water.power === i ? 'active ' : '') + (!s.charges[i] ? 'empty' : ''),
      ),
    )
    .join('')
  const g = s.goals.find((g) => g.n < g.total)
  let text =
    s.mode === 'zen'
      ? '不用挑颜色，按住一路划过去'
      : s.mode === 'daily'
        ? '画圈清同色，试试 40 步能拿多少分'
        : lessons[g?.type] || '去看看这一关的收获'
  if (s.mode === 'story' && g?.type === 'pop') {
    if (s.moves === 0) text = '双指可各连一串，松开一起消'
    else if (loopHint(s) && !s.loops) text = '沿同色果冻画一圈，回到起点'
    else if (s.moves % 4 === 0) text = '一次消除五颗，就能点亮星星'
    else if (s.moves > par(s)) text = '慢慢来，不限步数也能通关'
    else text = '斜着也能连，往回划可以撤一格'
  }
  if (s.mode === 'story' && s.gravity) text = '水流 ' + dirs[s.gravity] + '  ·  ' + text
  if (water.power >= 0) text = toolTip[water.power] + '  ·  取消'
  hint.className = water.power >= 0 ? 'armed' : ''
  hint.innerHTML =
    svg('<path d="M12 1Q13 11 22 12Q13 13 12 23Q11 13 2 12Q11 11 12 1" fill="#ffe78f"/>') + text
}
function turn(path, loop, power, second) {
  if (sheet.open || s.done) return
  const old = s.board.slice()
  const result = play(s, path, loop, power, second)
  if (!result) return
  water.burst(old, result, loop, power)
  if (loop) audio.effect('rainbow')
  else if (power >= 0) audio.effect(['bomb', 'wave', 'rainbow'][power])
  else if (result.stars.length) audio.effect('bomb')
  else if (result.pearl || result.flower) audio.effect('reward')
  const p = path.at(-1)
  const n = result.removed.length
  let label = loop
    ? '闭环 ×' + n
    : result.pearl
      ? '珍珠 +' + result.pearl
      : result.flower
        ? '花开 +' + result.flower
        : n >= 6
          ? n + ' 连消'
          : ''
  if (result.moves === 2) label = '双线 ×' + n
  const tag = document.createElement('span')
  tag.textContent = (label ? label + '  ' : '') + '+' + result.points
  tag.style.left = Math.min(66, Math.max(34, 10 + col(p) * 13.33)) + '%'
  tag.style.top = Math.max(18, 10 + row(p) * 13.33) + '%'
  if (loop || n >= 9) tag.className = 'big'
  const prev = $('#float span:last-child')
  if (prev) prev.remove()
  $('#float').append(tag)
  setTimeout(() => tag.remove(), 1000)
  for (const b of result.removed) data.totals[b.c]++
  water.power = -1
  if (s.done) {
    if (s.mode === 'daily') data.dailyBest = Math.max(data.dailyBest, s.score)
    else {
      data.stars[s.level - 1] = Math.max(data.stars[s.level - 1], s.stars)
      data.highs[s.level - 1] = Math.max(data.highs[s.level - 1], s.score)
    }
    finishTimer = setTimeout(() => {
      audio.effect('win')
      finish()
    }, 775)
  }
  paint()
  save()
}
function close() {
  sheet.close()
  current = ''
  freePoster()
}
function freePoster() {
  if (cardURL) {
    URL.revokeObjectURL(cardURL)
    cardURL = null
  }
  cardBlob = null
}
function panel(type, title, body, closeAct = 'close') {
  if (current === 'share') freePoster()
  water.cancel()
  current = type
  sheet.innerHTML = action(closeAct, '×', 'close') + '<h2 id="title">' + title + '</h2>' + body
  sheet.firstChild.setAttribute('aria-label', '关闭')
  if (!sheet.open) sheet.showModal()
  sheet.scrollTop = 0
}
const starline = (num, cls = 'stars') =>
  '<div class="' + cls + '">' + [1, 2, 3].map((i) => img('star', i <= num ? '' : 'dim')).join('') + '</div>'
const stat = (a, b) => '<span><b>' + a + '</b>' + b + '</span>'
const stats = () =>
  '<div class="box">' +
  stat(s.moves, '步数') +
  stat(s.best, '最长连消') +
  stat(s.loops, '闭环') +
  stat(s.pops, '消除') +
  '</div>'
function resumeStory() {
  const old = data.slots['s' + data.level]
  const level = old?.done ? Math.min(24, data.level + 1) : data.level
  start('story', level, !!data.slots['s' + level]?.done)
}
function finish() {
  const daily = s.mode === 'daily',
    last = !daily && s.level === 24
  const title = daily
    ? '今日挑战完成'
    : last
      ? '四季走了一圈'
      : s.level % 6 === 0
        ? '下一站，' + chapters[s.chapter + 1]
        : '第 ' + s.level + ' 关完成'
  const record = daily
    ? '今日最佳 ' + data.dailyBest.toLocaleString('en-US')
    : last
      ? '水庭里集齐了 ' + sum(data.stars) + ' 颗星'
      : s.stars === 3
        ? '三颗星，刚刚好'
        : par(s) + ' 步内过关，可以收齐三星'
  panel(
    'finish',
    title,
    (daily ? '<div class="stars">' + img('pearl') + '</div>' : starline(s.stars)) +
      '<strong>' +
      s.score.toLocaleString('en-US') +
      '</strong><p>' +
      record +
      '</p>' +
      stats() +
      flex(
        action('share', '分享战绩', 'soft'),
        action(
          daily ? 'story' : last ? 'map' : 'next',
          daily ? '回到主线' : last ? '重游水庭' : '下一关  ›',
        ),
      ) +
      action('restart', '再玩一次', 'quiet'),
    daily ? 'story' : 'map',
  )
}
function info() {
  let detail =
    s.mode === 'zen'
      ? '任意颜色都能连，不限步数。'
      : s.goals
          .map(
            (g) =>
              '<div class="steps">' +
              goalImage(g) +
              '<div><b>' +
              goalText[g.type] +
              '　' +
              g.n +
              ' / ' +
              g.total +
              '</b>' +
              lessons[g.type] +
              '</div></div>',
          )
          .join('')
  if (s.mode === 'story')
    detail +=
      '<p>水流 ' +
      dirs[s.gravity] +
      '　' +
      par(s) +
      ' 步内三星 · ' +
      Math.floor(par(s) * 1.65) +
      ' 步内两星<br>超过步数也能通关，历史最高分 ' +
      data.highs[s.level - 1].toLocaleString('en-US') +
      '</p>'
  panel(
    'info',
    s.mode === 'story' ? names[s.level - 1] : modeLabels[s.mode],
    stats() +
      detail +
      flex(
        action('help', '玩法', 'soft'),
        action('restart-check', '重玩', 'soft'),
        action('close', '继续'),
      ),
  )
}
function how() {
  const step = (icon, head, body) =>
    '<div class="steps">' + img(icon) + '<div><b>' + head + '</b>' + body + '</div></div>'
  panel(
    'help',
    '怎么玩',
    step('j2', '轻点消一片', '上下左右连着的同色果冻会一起消掉，落单的也能点。') +
      step(
        'j0',
        '连同色，画个圈',
        '双指各连一串，全部松开后一起消，每串各算一步，重叠的果冻只计一次。拖动时可以斜连，往回划能撤一格。串起至少四颗再划回起点，清掉全池同色，得分翻三倍。',
      ) +
      step(
        'star',
        '把星星连起来',
        '一次消掉五颗，或完成闭环，就能生出星星。点掉它会炸开周围九格，也能引爆下一颗。',
      ) +
      step(
        'wand',
        '道具会自己充能',
        '花火炸九格，潮汐清十字，彩虹清同色。点道具再点果冻。普通消除会补充次数。',
      ) +
      step(
        'pearl',
        '珍珠、冰和睡莲',
        '消掉珍珠或送到岸边。点掉带冰的果冻破冰。在睡莲上或旁边消除两次，让花盛开。',
      ) +
      '<p>点顶部查看目标。主线不限时，步数只影响星级。<br>自在模式可以跨颜色连，适合随手划。</p>' +
      flex(action('close', '知道了')),
  )
}
function map(ch = s.chapter) {
  chapterTab = ch
  const tabs = chapters.map((n, i) => action('tab' + i, n.slice(0, 2), i === ch ? 'active' : '')).join('')
  const cells = names
    .slice(ch * 6, ch * 6 + 6)
    .map((n, i) => {
      const l = ch * 6 + i + 1,
        locked = l > unlock()
      const tile =
        '<b>' +
        String(l).padStart(2, '0') +
        '</b><small>' +
        n +
        '</small>' +
        starline(data.stars[l - 1], 'starline')
      return action(
        'level' + l,
        tile,
        'tile' + (locked ? ' dim' : s.level === l && s.mode === 'story' ? ' active' : ''),
      )
    })
    .join('')
  panel(
    'map',
    '四季之旅',
    '<div class="tabs">' +
      tabs +
      '</div><div class="view" style="background-image:url(' +
      src(themes[ch]) +
      ')">' +
      chapters[ch] +
      '</div><div class="album">' +
      cells +
      '</div><p>已收集 ' +
      sum(data.stars) +
      ' / 72 颗星 · 已通关 ' +
      data.stars.filter(Boolean).length +
      ' / 24</p>' +
      flex(action('zen' + ch, '在这里自在玩', 'soft'), action('resume', s.done ? '继续主线' : '继续游戏')),
  )
}
function book() {
  let cards = petals
    .map(
      (name, i) =>
        '<div class="tile">' +
        img('j' + i, data.totals[i] ? '' : 'dim') +
        name +
        '<small>' +
        data.totals[i] +
        ' 颗</small></div>',
    )
    .join('')
  let ach = [
    ['一池星光', sum(data.stars), 36],
    ['消暑能手', sum(data.totals), 2000],
    ['四季常客', data.stars.filter(Boolean).length, 24],
  ]
  panel(
    'book',
    '水庭图鉴',
    '<p>累计消除了 ' +
      sum(data.totals) +
      ' 颗果冻</p><div class="album">' +
      cards +
      '</div><p>水庭成就</p><div class="box">' +
      ach.map(([n, num, v]) => stat(num >= v ? '达成' : num + '/' + v, n)).join('') +
      '</div><p>' +
      (memoryOnly ? '当前浏览器无法保存进度' : '进度自动保存在这台设备的浏览器里') +
      '</p>' +
      flex(action('close', '回水庭')),
  )
}
function modePage(mode) {
  if (s.mode === mode) {
    resumeStory()
    return
  }
  if (mode === 'daily')
    panel(
      'daily',
      '每日挑战',
      img('pearl') +
        '<p>今天的开局对每个人都一样。<br>用 40 步拿高分，明天换一池新果冻。<br>今日最佳 ' +
        (data.date === dayKey() ? data.dailyBest : 0).toLocaleString('en-US') +
        '</p>' +
        flex(
          action('close', '稍后', 'soft'),
          action(
            'daily-go',
            data.slots.daily && !data.slots.daily.done && data.date === dayKey() ? '接着挑战' : '开始挑战',
          ),
        ),
    )
  else
    panel(
      'zen',
      '自在模式',
      img('lotus') +
        '<p>不必找同色，指尖划到哪里就消到哪里。<br>挑个喜欢的季节，主线会留在原地。</p><div class="album seasons">' +
        chapters
          .map((n, i) =>
            action('zen' + i, n, 'view').replace(
              '<button',
              '<button style="background-image:url(' + src(themes[i]) + ')"',
            ),
          )
          .join('') +
        '</div>',
    )
}
const url = 'https://jevonscode.github.io/bobogarden/'
function shareText() {
  if (!s.pops) return '借你一小池夏天。来《啵啵水庭》画个圈，把同色果冻一起戳破！'
  if (s.mode === 'zen')
    return (
      '我在《啵啵水庭》一口气划掉了 ' + s.best + ' 颗果冻，拿到 ' + s.score + ' 分。你能一笔划完 49 颗吗？'
    )
  return (
    '我在《啵啵水庭》' +
    (s.mode === 'story' ? '第 ' + s.level + ' 关' : modeLabels[s.mode]) +
    '拿了 ' +
    s.score +
    ' 分，最长一次消了 ' +
    s.best +
    ' 颗。你能画出几个圈？'
  )
}
async function share() {
  back = s.done ? 'finish' : 'close'
  panel(
    'share',
    '分享水庭',
    '<div id="poster"><p>正在画你的战绩卡…</p></div><p id="sharestatus">把这池果冻送给朋友</p>' +
      flex(
        action('copy', '复制战绩和链接', 'soft'),
        action('download', '保存图片', 'soft'),
        navigator.share ? action('native', '分享') : '',
      ) +
      '<div id="manual"></div>',
    back,
  )
  const box = $('#poster')
  try {
    const card = await makeCard({
      score: s.score,
      level: s.level,
      best: s.best,
      mode: s.mode,
      pond: themes[season()],
      name: names[s.level - 1],
      stars: s.stars,
    })
    const blob = await new Promise((resolve) => card.toBlob(resolve))
    if (!box.isConnected) return
    if (!blob) throw Error()
    cardBlob = blob
    cardURL = URL.createObjectURL(blob)
    box.innerHTML = '<img class="poster" src="' + cardURL + '" alt="带有扫码入口的水庭战绩卡">'
  } catch {
    if (box.isConnected) box.innerHTML = '<p>战绩卡没画好，可以先分享链接。</p>'
  }
}
async function shareAction(act) {
  const el = $('#sharestatus')
  try {
    if (act === 'copy') {
      await navigator.clipboard.writeText(shareText() + '\n' + url)
      el.textContent = '战绩和链接已复制'
    } else if (act === 'download') {
      if (!cardURL) {
        el.textContent = '战绩卡准备好后再试一次'
        return
      }
      const a = document.createElement('a')
      a.download = '啵啵水庭-' + s.score + '.png'
      a.href = cardURL
      a.click()
      el.textContent = '也可以长按上面的图片保存'
    } else {
      const item = { title: '啵啵水庭', text: shareText(), url }
      if (cardBlob) {
        const files = [new File([cardBlob], 'bobogarden.png', { type: 'image/png' })]
        if (navigator.canShare?.({ files })) item.files = files
      }
      await navigator.share(item)
    }
  } catch (e) {
    if (e.name === 'AbortError' || !el.isConnected) return
    el.textContent = '长按或选中下方链接复制'
    $('#manual').innerHTML = '<input readonly aria-label="游戏链接" value="' + url + '">'
    $('#manual input').value = shareText() + ' ' + url
    $('#manual input').select()
  }
}
function act(a) {
  if (!a) return
  if (s.done && !sheet.open) {
    clearTimeout(finishTimer)
    finish()
    return
  }
  if (a === 'sound') {
    data.muted = !data.muted
    sound()
    save()
    audio.effect('tap')
    return
  }
  audio.unlock()
  audio.effect('tap')
  if (a.startsWith('power')) {
    const i = Number(a.at(-1))
    if (!s.charges[i]) {
      flash('再消除 ' + (costs[i] - s.meter[i]) + ' 颗，就能用' + powers[i])
      return
    }
    water.cancel()
    water.power = water.power === i ? -1 : i
    updatePower()
    return
  }
  if (a.startsWith('tab')) return map(+a.at(-1))
  if (a.startsWith('level')) {
    const l = +a.slice(5)
    if (l > unlock()) {
      $('#sheet p').textContent = '先完成第 ' + (l - 1) + ' 关，就能来这里'
      return
    }
    return start('story', l, !!data.slots['s' + l]?.done)
  }
  if (/^zen\d$/.test(a)) {
    data.zenSeason = +a.at(-1)
    return start('zen')
  }
  switch (a) {
    case 'close':
      if (s.done && current === 'share') finish()
      else if (s.done && current === 'finish' && s.mode === 'story') map()
      else if (s.done) resumeStory()
      else close()
      break
    case 'resume':
      if (s.done) resumeStory()
      else close()
      break
    case 'hud':
      info()
      break
    case 'hint':
      if (water.power >= 0) {
        water.power = -1
        updatePower()
      } else info()
      break
    case 'help':
      how()
      break
    case 'map':
      map()
      break
    case 'book':
      book()
      break
    case 'share':
      share()
      break
    case 'download':
    case 'copy':
    case 'native':
      shareAction(a)
      break
    case 'finish':
      finish()
      break
    case 'next':
      audio.effect('start')
      start('story', Math.min(24, s.level + 1), !!data.slots['s' + (s.level + 1)]?.done)
      break
    case 'restart-check':
      panel(
        'check',
        '从头再来？',
        '<p>本局分数和进度会清空，星星和图鉴会保留。</p>' +
          flex(action('close', '接着玩', 'soft'), action('restart', '重新开始')),
      )
      break
    case 'restart':
      start(s.mode, s.level, true)
      break
    case 'daily':
    case 'zen':
      modePage(a)
      break
    case 'daily-go':
      start('daily', 1, !!data.slots.daily?.done)
      break
    case 'story':
      resumeStory()
      break
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (b) act(b.dataset.act || b.id)
  else if (e.target === sheet) {
    const r = sheet.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) act('close')
  }
})
sheet.addEventListener('cancel', (e) => {
  e.preventDefault()
  act('close')
})
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !sheet.open && water.power >= 0) {
    water.power = -1
    updatePower()
  }
})
start(data.mode, data.level)
sound()
ready
  .then(() => {
    $('#splash').remove()
    if (memoryOnly) flash('浏览器未开启存储，这次进度只能保留到关掉网页')
  })
  .catch(() => {
    $('#splash').innerHTML = '果冻没能到齐，请检查网络后刷新。' + action('retry', '重新加载')
    $('#splash button').onclick = () => location.reload()
  })
