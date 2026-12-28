// The open journal is drawn from type, paper contours and layered page edges.
// The page texture contains only the fictional writing excerpts below.
const many = (s, n) => Array.from(n.querySelectorAll(s))
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)),
  mix = (a, b, u) => a + (b - a) * u,
  pi = Math.PI
const rng = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const drawBox = (el, w, h, d = 2) => {
  el.width = Math.round(w * d)
  el.height = Math.round(h * d)
  const c = el.getContext('2d')
  c.setTransform(el.width / w, 0, 0, el.height / h, 0, 0)
  return c
}

const texture = (el, w, h, light, night) => {
  const c = drawBox(el, w, h, 1.2),
    buf = c.createImageData(el.width, el.height),
    p = buf.data,
    r = rng(842)
  for (let i = 0; i < p.length; i += 4) {
    let n = r() > 0.5 ? 255 : 0
    p[i] = p[i + 1] = p[i + 2] = n
    p[i + 3] = Math.round(r() * (night ? 8 : 12))
  }
  c.putImageData(buf, 0, 0)
}
function renderAt(app, draw) {
  const canv = many('canvas', app)
  let prev = [],
    scheduled = 0
  function redraw() {
    scheduled = 0
    const w = app.clientWidth,
      h = app.clientHeight
    if (!w || !h || (prev[0] === w && prev[1] === h && prev[2] === true)) return
    prev = [w, h, true]
    const mob = w <= 660,
      s = Math.min(clamp(window.devicePixelRatio, 1.3, 2), Math.sqrt(2650000 / (w * h)))
    const points = many('.rs-topics button', app).map((el) => {
      const br = el.getBoundingClientRect(),
        ar = app.getBoundingClientRect()
      return {
        x: br.left - ar.left + br.width * 0.5,
        y:
          br.bottom -
          ar.top -
          ((br.height - parseFloat(getComputedStyle(el).lineHeight) - 16) * 0.5 + 3.5),
      }
    })

    texture(canv[4], Math.min(w, 640), Math.min(h, 640), true, true)
    const g = canv.slice(0, 4).map((v) => drawBox(v, w, h, s))
    draw({ g, w, h, mob, points, theme: true })
  }
  const obs = new ResizeObserver(() => {
    if (!scheduled) scheduled = requestAnimationFrame(redraw)
  })
  obs.observe(app)
  redraw()
  return () => {
    obs.disconnect()
    cancelAnimationFrame(scheduled)
  }
}
const snippets = [
  '领导者将决策权交给员工后，员工可能会主动提出对工作流程的修改意见。本文关注授权如何改变员工对发言后果的预期。',
  '两个研究关注的结果变量均为员工建言。一项考察员工如何判断自己能否改变现状，另一项考察他们如何估计提出异议的风险。',
  '为比较两种解释，需要明确建议来自何人、员工向谁提出建议，以及组织如何回应不同类型的意见。不同场景中的行为仍有待考察。',
  '当员工相信自己的意见能够影响最终安排时，他们可能愿意为提出改进建议投入更多时间。本段仅用于说明如何从理论推理形成可检验的假设。',
  '研究设计需要区分员工提出建议的意愿与实际提出建议的行为。前者可以通过量表测量，后者还需要明确观察的时间窗口和行为记录方式。',
  '在报告结果时，研究者需要同时说明估计的不确定性。一次观察能够说明变量之间的关系，确立因果关系还需要额外的研究设计。',
]
const pages = []
function printed(side) {
  if (pages[side]) return pages[side]
  const el = document.createElement('canvas'),
    c = drawBox(el, 1280, 740, 1)
  c.fillStyle = '#101010'
  c.textAlign = 'left'
  c.strokeStyle = '#101010'
  c.font = '19px "Songti SC",serif'
  c.fillText(side ? '组织行为与人力资源管理' : '管理学研究札记', 96, 46)
  c.fillText(side ? '13' : '12', 1154, 46)
  c.beginPath()
  c.moveTo(94, 62)
  c.lineTo(1180, 62)
  c.stroke()
  c.font = '600 30px "Songti SC",serif'
  c.fillText(side ? '二、理论分析与研究假设' : '一、问题的提出', 94, 127)
  c.font = '24px "Songti SC",serif'
  for (let col = 0; col < 2; col++) {
    let y = 182
    for (let i = 0; i < 4; i++) {
      const txt = snippets[(side * 3 + i + col * 2) % snippets.length]
      for (let j = 0; j < txt.length;) {
        const take = j ? 20 : 18
        c.fillText(txt.slice(j, j + take), 95 + (j ? 0 : 48) + col * 552, y)
        j += take
        y += 39
      }
      y += 11
    }
  }
  pages[side] = c.getImageData(0, 0, 1280, 740).data
  return pages[side]
}
function haze(c, x, y, w, h, pigment, alpha) {
  c.save()
  c.translate(x, y)
  c.scale(w, h)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  g.addColorStop(0, pigment)
  g.addColorStop(1, pigment + '00')
  c.fillStyle = g
  c.globalAlpha = alpha
  c.fillRect(-1, -1, 2, 2)
  c.restore()
}
function path(c, points, color, width, alpha = 1) {
  c.strokeStyle = color
  c.lineWidth = width
  c.globalAlpha = alpha
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  points.forEach((p, i) => {
    if (!i) c.moveTo(...p)
    else if (p.length === 6) c.bezierCurveTo(...p)
    else if (p.length === 4) c.quadraticCurveTo(...p)
    else c.lineTo(...p)
  })
  c.stroke()
  c.globalAlpha = 1
}
function openPages(c, w, h, mobile, dim) {
  const el = c.canvas,
    W = el.width,
    H = el.height,
    buf = c.createImageData(W, H),
    dst = buf.data
  const rand = rng(4712),
    spine = 0.464
  const left = printed(0),
    right = printed(1)
  const amt = mobile ? 0.88 : 1
  const count = 52,
    stack = []
  for (let j = 0; j < count; j++) stack.push([rand(), rand(), rand(), rand(), rand()])
  for (let i = 0; i < W; i++) {
    const x = i / W,
      fromRight = x > spine,
      dir = fromRight ? 1 : -1,
      src = fromRight ? right : left
    const s = Math.abs(x - spine) / 0.55
    const crest = 1 - Math.exp(-s * 9)
    const arc = fromRight
      ? 0.069 * crest + 0.093 * s + 0.021 * Math.sin(5.48 * s) + 0.119 * Math.pow(s, 5)
      : 0.056 * crest + 0.094 * s + 0.078 * Math.sin(2.49 * s) - 0.031 * Math.sin(s * 7.8)
    const frame = mobile ? 0.893 : 0.872
    const back = frame - arc * amt
    const front =
      frame +
      0.122 -
      amt *
        (fromRight
          ? 0.064 * crest + 0.141 * s + 0.031 * Math.sin(s * 5.3)
          : 0.079 * crest + 0.04 * s + 0.038 * Math.sin(s * 2.74) - 0.047 * Math.sin(s * 6.6))
    const gap =
      amt *
      (fromRight
        ? 0.02 * crest * (0.5 + 0.5 * Math.cos(6.1 * s)) + 0.068 * Math.pow(s, 6)
        : 0.058 * crest * (0.5 - 0.5 * Math.cos(s * 5.35)))
    const illum =
      clamp(0.48 + 0.22 * Math.sin(s * 3.33 + 0.72) + 0.11 * Math.sin(s * 8.26 - 1.44) + dir * 0.025) *
      (0.42 + 0.58 * (1 - Math.exp(-19 * s)))
    const u = Math.round((fromRight ? s : 1 - s) * 1279)
    const set = (y, v, alpha = 1) => {
      const k = (y * W + i) * 4
      const density = clamp(v) * (0.96 - rand() * 0.08) * (dim ? 0.91 : 1)
      dst[k] = 15 + density * 161
      dst[k + 1] = 25 + density * 164
      dst[k + 2] = 32 + density * 161
      dst[k + 3] = Math.round(clamp(alpha) * 255)
    }
    for (let y = Math.floor(back * H); y < Math.ceil(front * H); y++) {
      const z = clamp((y / H - back) / (front - back)),
        ty = Math.floor(z * 733),
        tx = clamp(u + Math.round(37 * z * dir * s + 29 * z), 0, 1279)
      const ink =
        (src[(ty * 1280 + tx) * 4 + 3] +
          src[((ty + 2) * 1280 + tx) * 4 + 3] +
          src[((ty + 4) * 1280 + tx) * 4 + 3]) /
        765
      const value = illum * (0.52 + 0.38 * z + 0.12 * Math.exp(-z * 34) - 0.34 * ink) + 0.02
      set(y, value, y < back * H ? clamp(y + 1 - back * H) : 1)
    }
    let previous = front * H
    for (let y = Math.round(previous); y < Math.min(H, Math.round((front + gap) * H)); y++) {
      const u = (y - previous) / Math.max(1, gap * H)
      set(y, 0.035 + 0.17 * u + 0.3 * Math.exp(-Math.abs(y - previous)) + 0.08 * Math.pow(u, 6))
    }
    previous = (front + gap) * H
    for (let k = 0; k < count; k++) {
      const f = (k + 1) / count,
        [a, b, cc, d, e] = stack[k]
      const curve =
        front +
        gap * (1 - f) +
        0.274 * f +
        s *
          crest *
          (0.03 * Math.sin(f * 5.81 + dir * 0.75) * f - 0.07 * f * Math.sin(s * 2.64 + f * 1.42)) +
        0.006 * a * crest
      const bottom = curve * H
      const light =
        (0.46 + 0.34 * Math.sin(s * 3.6 + f * 3.1 + 0.15) + 0.2 * Math.sin(7 * s + f * 9.56 + dir)) *
        (0.3 + crest * 0.73)
      const edge = 0.13 + light * (0.6 + 0.24 * cc) * (1 - f * 0.86),
        face = 0.05 + light * (0.14 + 0.24 * b) * (1 - f * 0.85)
      for (let y = Math.max(0, Math.round(previous)); y < Math.min(H, Math.round(bottom)); y++) {
        const top = ((y - previous) / H) * 640
        set(
          y,
          mix(face, edge, Math.exp(-Math.max(top, 0) * 1.1)) * (1 - 0.45 * clamp((y / H - 0.86) * 7)),
        )
      }
      previous = Math.max(previous, bottom)
    }
    for (let y = Math.round(previous); y < H; y++) set(y, 0.046)
  }
  c.putImageData(buf, 0, 0)
}
function particle(c, x, y, r, v, a) {
  c.fillStyle = v
  c.globalAlpha = a
  c.beginPath()
  c.arc(x, y, r, 0, pi * 2)
  c.fill()
  c.globalAlpha = 1
}
function drawNight({ g, w, h, mob, points, theme }) {
  const [sky, fold, book, line] = g,
    rand = rng(2638)
  const air = sky.createLinearGradient(0, 0, w * 0.12, h)
  air.addColorStop(0, theme ? '#131d27' : '#17232d')
  air.addColorStop(0.43, theme ? '#1d2b35' : '#202e37')
  air.addColorStop(0.83, theme ? '#3c4c52' : '#40555e')
  air.addColorStop(1, '#222f36')
  sky.fillStyle = air
  sky.fillRect(0, 0, w, h)
  haze(sky, w * 0.81, h * 0.61, w * 0.46, h * 0.38, '#728892', 0.21)
  haze(sky, w * 0.06, h * 0.61, w * 0.46, h * 0.38, '#637c83', 0.24)
  haze(sky, w * 0.48, h * 0.81, w * 0.4, h * 0.31, '#9ba5a3', 0.22)
  const colors = ['#d7e3e4', '#98b4bb', '#9db9be', '#ced6d3']
  for (let i = 0; i < 95; i++) {
    const x = rand() * w,
      y = (0.07 + 0.74 * rand()) * h,
      v = rand()
    if (x > 0.2 * w && x < 0.8 * w && y < 0.59 * h) continue
    particle(sky, x, y, 0.34 + 0.6 * rand(), colors[i % 4], 0.13 + 0.25 * v)
  }
  for (let side = 0; side < 2; side++) {
    const rev = side === 1 ? 1 : -1
    for (let i = 0; i < 64; i++) {
      const f = i / 63,
        pts = []
      for (let j = 0; j <= 128; j++) {
        const q = j / 128,
          x = (0.5 + rev * q * 0.55) * w
        const y =
          (0.89 +
            0.09 * f -
            (0.24 + 0.038 * Math.sin(f * 5.4 + side)) * Math.pow(q, 0.64) +
            0.067 * Math.sin(6 * q + f * 3.5 - side) * q +
            0.053 * f * Math.sin(4.8 * q)) *
            (mob ? 0.81 : 1) +
          (mob ? 0.185 : 0)
        pts.push([x, y * h])
      }
      path(fold, pts, colors[i % 4], 0.55, 0.08 + 0.1 * Math.sin(f * pi))
    }
  }
  openPages(book, w, h, mob, theme)
  const [a, b, d, e] = points
  const high = mob ? 0.055 : 0.105,
    low = mob ? 0.045 : 0.064
  const pts = [
    [0, a.y - high * h],
    [a.x * 0.45, a.y - high * h * 0.4, a.x * 0.6, a.y - 5, a.x, a.y],
    [a.x + w * 0.08, a.y + 4, b.x - w * 0.09, b.y, b.x, b.y],
    [b.x + w * 0.085, b.y, d.x - w * 0.08, d.y, d.x, d.y],
    [d.x + w * 0.1, d.y, e.x - w * 0.09, e.y, e.x, e.y],
    [e.x + w * 0.08, e.y, w * 0.94, (0.64 - low) * h, w, e.y - high * h * 0.8],
  ]
  path(line, pts, '#cbdada', 0.87, 0.64)
  for (let i = 0; i < 19; i++) {
    const ratio = i / 18,
      curve = ratio * ratio
    const wave = [
      [0, (mob ? 0.55 : 0.441) * h + ratio * 0.13 * h],
      [
        0.17 * w,
        (0.89 - ratio * 0.055) * h,
        0.26 * w,
        (0.57 + curve * 0.21) * h,
        0.47 * w,
        (0.8 - ratio * 0.035) * h,
      ],
      [
        0.62 * w,
        (0.86 - ratio * 0.14) * h,
        0.9 * w,
        (0.65 + ratio * 0.13) * h,
        w,
        (0.39 + 0.21 * ratio) * h,
      ],
    ]
    path(fold, wave, colors[i % 4], i === 1 ? 0.85 : 0.66, i === 0 ? 0.38 : 0.09)
  }
}
export function mountNight(app) {
  const stop = renderAt(app, drawNight)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const [sky, wave, book] = many('canvas', app)
  let tx = 0,
    ty = 0,
    x = 0,
    y = 0,
    animation = 0
  const move = () => {
    animation = 0
    x = Math.abs(tx - x) < 0.003 ? tx : x + (tx - x) * 0.1
    y = Math.abs(ty - y) < 0.003 ? ty : y + (ty - y) * 0.1
    wave.style.transform = 'translate3d(' + x * 10 + 'px,' + y * 3.5 + 'px,0) rotate(' + x * 0.32 + 'deg)'
    book.style.transform =
      'perspective(1400px) translate3d(' +
      -x * 4 +
      'px,' +
      -y * 2.5 +
      'px,0) rotateX(' +
      y * 0.85 +
      'deg) rotateY(' +
      -x * 0.42 +
      'deg) rotate(' +
      -x * 0.18 +
      'deg)'
    if (tx !== x || ty !== y) animation = requestAnimationFrame(move)
  }
  const set = (a, b) => {
    tx = a
    ty = b
    if (!animation) animation = requestAnimationFrame(move)
  }
  const center = () => {
    if (motion.matches) x = y = 0
    set(0, 0)
  }
  const pointer = (e) => {
    if (motion.matches || e.pointerType === 'touch') return
    const r = app.getBoundingClientRect()
    set(clamp((e.clientX - r.left) / r.width) * 2 - 1, clamp((e.clientY - r.top) / r.height) * 2 - 1)
  }
  app.addEventListener('pointermove', pointer)
  app.addEventListener('pointerleave', center)
  motion.addEventListener('change', center)
  return () => {
    stop()
    cancelAnimationFrame(animation)
    app.removeEventListener('pointermove', pointer)
    app.removeEventListener('pointerleave', center)
    motion.removeEventListener('change', center)
  }
}
