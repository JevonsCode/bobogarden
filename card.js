// Render directly to a fixed-size canvas so sharing works at any device scale.
const seasons = {
  summer: ['借你一小池夏天', 0, 2, 3],
  autumn: ['捎你一池秋色', 5, 1, 4],
  winter: ['请你看一场雪', 4, 3, 0],
  spring: ['送你一池春光', 2, 0, 1],
}

function loadArt(file) {
  return new Promise((resolve, reject) => {
    const art = new Image()
    art.onload = () => resolve(art)
    art.onerror = () => reject(new Error('图片加载失败 ' + file))
    art.src = new URL('./assets/' + file, import.meta.url).href
  })
}

export async function makeCard({ score, level, best, mode, pond, name, stars }) {
  const [message, ...characters] = seasons[pond] || seasons.summer
  const [scene, logo, star, qr, ...jellies] = await Promise.all([
    loadArt(pond + '.webp').catch(() => loadArt('summer.webp')),
    loadArt('logo.webp'),
    loadArt('star.webp'),
    loadArt('qr.png'),
    ...characters.map((n) => loadArt('j' + n + '.webp')),
  ])
  const card = document.createElement('canvas')
  card.width = 900
  card.height = 1200
  const ctx = card.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.textBaseline = 'middle'
  const ink = '#104d51'
  const mint = '#288578'

  function text(value, x, y, size, weight = 700, color = ink, align = 'center', max = 720) {
    ctx.font = weight + ' ' + size + 'px "Nunito", "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(value, x, y, max)
  }

  function place(art, x, y, width, height, angle = 0, shadow = false) {
    const k = Math.min(width / art.width, height / art.height)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    if (shadow) {
      ctx.shadowColor = 'rgba(4,80,85,0.22)'
      ctx.shadowBlur = 16
      ctx.shadowOffsetY = 9
    }
    ctx.drawImage(art, (-art.width * k) / 2, (-art.height * k) / 2, art.width * k, art.height * k)
    ctx.restore()
  }

  const zoom = Math.max(900 / scene.width, 600 / scene.height)
  ctx.drawImage(scene, (900 - scene.width * zoom) / 2, 0, scene.width * zoom, scene.height * zoom)
  place(logo, 450, 195, 480, 235, -0.04, true)

  for (const [x, y, r] of [
    [250, 352, 16],
    [292, 336, 6],
    [619, 328, 10],
    [695, 401, 20],
  ]) {
    ctx.beginPath()
    ctx.moveTo(x, y - 1.3 * r)
    ctx.quadraticCurveTo(x + r * 0.1, y, x + r, y)
    ctx.quadraticCurveTo(x + r * 0.1, y, x, y + 1.3 * r)
    ctx.quadraticCurveTo(x - r * 0.1, y, x - r, y)
    ctx.quadraticCurveTo(x - r * 0.1, y, x, y - 1.3 * r)
    ctx.fillStyle = '#ffffec'
    ctx.fill()
  }

  // Two waterlines frame the illustration without covering the cat.
  function wave(y, fill) {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.moveTo(0, y - 20)
    ctx.bezierCurveTo(245, y + 75, 505, y - 75, 900, y - 4)
    ctx.lineTo(900, 1200)
    ctx.lineTo(0, 1200)
    ctx.closePath()
    ctx.fill()
  }
  wave(543, 'rgba(195,255,239,0.83)')
  wave(559, '#fffcf0')
  place(jellies[0], 289, 494, 148, 148, -0.23, true)
  place(jellies[2], 611, 488, 145, 145, 0.25, true)
  place(jellies[1], 450, 472, 200, 200, 0.07, true)

  const stage =
    mode === 'daily'
      ? '每日挑战'
      : mode === 'zen'
        ? '自在模式'
        : '第 ' + String(level).padStart(2, '0') + ' 关' + (name ? '  ·  ' + name : '')
  text(stage, 450, stars ? 640 : 659, 42)
  if (stars > 0) {
    for (let i = 0; i < stars; i++) {
      const offset = i - (stars - 1) / 2
      place(star, 450 + offset * 67, 710 + Math.abs(offset) * 7, 58, 58, offset * 0.2)
    }
  }
  const y = stars > 0 ? 827 : 790
  ctx.fillStyle = '#c9e0ce'
  ctx.fillRect(449, y - 26, 2, 100)
  const points = score.toLocaleString('en-US')
  text(points, 247, y, Math.min(84, 602 / points.length), 900, ink, 'center', 337)
  text(best, 653, y, 84, 900)
  text('本局得分', 247, y + 76, 29, 600, mint)
  text('最长连消', 653, y + 76, 29, 600, mint)

  const divider = stars > 0 ? 963 : 940
  ctx.strokeStyle = '#aed5c6'
  ctx.lineWidth = 3
  ctx.setLineDash([9, 9])
  ctx.beginPath()
  ctx.moveTo(58, divider)
  ctx.lineTo(842, divider)
  ctx.stroke()
  text(message, 75, 1046, 48, 800, ink, 'left')
  text('长按识别二维码，来水庭玩一局', 76, 1120, 29, 500, mint, 'left')
  ctx.save()
  ctx.shadowColor = 'rgba(4,80,85,0.12)'
  ctx.shadowBlur = 18
  ctx.shadowOffsetY = 4
  ctx.beginPath()
  if (ctx.roundRect) ctx.roundRect(638, 986, 189, 189, 20)
  else ctx.rect(638, 986, 189, 189)
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.restore()
  ctx.save()
  ctx.clip()
  ctx.drawImage(qr, 640, 988, 185, 185)
  ctx.restore()
  return card
}
