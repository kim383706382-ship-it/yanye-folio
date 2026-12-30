// A very faint 3D meridian chart behind the printed frontispiece. Perspective
// belongs to the coordinates of the chart, so the engraved page stays sharp.
export function mountNight(stage) {
  const host = stage.querySelector('.scene')
  const canvas = host?.querySelector('canvas')
  const ctx = canvas?.getContext('2d')
  if (!ctx) return
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0,
    width = 0,
    height = 0,
    tx = 0,
    ty = 0,
    x = 0,
    y = 0
  const tau = 2 * Math.PI
  const dot = (u, v, r, opacity, ring = false) => {
    ctx.beginPath()
    ctx.arc(u, v, r, 0, tau)
    ctx.globalAlpha = opacity
    if (ring) ctx.stroke()
    else ctx.fill()
  }
  function draw() {
    frame = 0
    if (!width || !height) return
    x = Math.abs(tx - x) < 0.003 ? tx : x + (tx - x) * 0.14
    y = Math.abs(ty - y) < 0.003 ? ty : y + (ty - y) * 0.14
    ctx.clearRect(0, 0, width, height)
    ctx.strokeStyle = '#a9c7d2'
    ctx.fillStyle = '#e2dfc8'
    ctx.lineWidth = 0.75
    let seed = 3464
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let j = 0; j < 75; j++) {
      const depth = rand()
      dot(
        (0.03 + rand() * 0.94) * width + x * depth * 7,
        rand() * height + y * depth * 5,
        depth * 0.94 + 0.31,
        0.14 + rand() * 0.45,
      )
    }
    const orbit = (radius, angle, tilt, opacity, accent) => {
      const a = angle + x * 0.03,
        b = tilt + y * 0.047
      const at = (t) => {
        const u = radius * Math.cos(t),
          v = radius * Math.sin(t) * Math.sin(b)
        const perspective = 1 / (1 + 0.23 * radius * Math.cos(b) * Math.sin(t))
        return [
          width * (0.5 + (u * Math.cos(a) - v * Math.sin(a)) * perspective),
          height * 0.572 + width * (u * Math.sin(a) + v * Math.cos(a)) * perspective,
        ]
      }
      ctx.beginPath()
      for (let i = 0; i <= 176; i++) ctx.lineTo(...at((i * tau) / 176))
      ctx.globalAlpha = opacity
      ctx.stroke()
      for (const t of accent) {
        const [u, v] = at(t)
        dot(u, v, 1.8, 0.84)
        dot(u, v, 4.8, 0.43, true)
      }
    }
    orbit(0.422, -0.32, 0.465, 0.36, [3.65, 5.15, 6.18])
    orbit(0.463, 0.19, 0.445, 0.26, [3.18, 4.14, 5.85])
    ctx.setLineDash([1, 5])
    orbit(0.427, -0.32, 0.475, 0.34, [])
    ctx.setLineDash([])
    if (x !== tx || y !== ty) frame = requestAnimationFrame(draw)
  }
  function queue() {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function resize() {
    width = host.clientWidth
    height = host.clientHeight
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    queue()
  }
  function reset() {
    if (reduce.matches) x = y = 0
    tx = ty = 0
    queue()
  }
  function move(e) {
    if (reduce.matches || e.pointerType !== 'mouse') return
    const r = stage.getBoundingClientRect()
    tx = (2 * (e.clientX - r.left)) / r.width - 1
    ty = (2 * (e.clientY - r.top)) / r.height - 1
    queue()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(host)
  stage.addEventListener('pointermove', move)
  stage.addEventListener('pointerleave', reset)
  reduce.addEventListener('change', reset)
  return () => {
    ro.disconnect()
    cancelAnimationFrame(frame)
    stage.removeEventListener('pointermove', move)
    stage.removeEventListener('pointerleave', reset)
    reduce.removeEventListener('change', reset)
  }
}
