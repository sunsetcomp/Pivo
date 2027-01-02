// Snowfall and festive garlands layered behind the launcher while the Winter
// palette is active. Everything is decoration: pointer-events stay off and the
// animation is skipped when the system asks for reduced motion.

interface Flake {
  x: number
  y: number
  radius: number
  speed: number
  sway: number
  phase: number
  alpha: number
}

interface GarlandBulb {
  color: string
  x: number
  y: number
  delay: number
}

const BULB_COLORS = ['#ff5a5f', '#ffd36b', '#8fd3ff', '#7de0c0', '#ffb347', '#c792ff']
const SVG_NS = 'http://www.w3.org/2000/svg'

let layer: HTMLDivElement | null = null
let canvas: HTMLCanvasElement | null = null
let context: CanvasRenderingContext2D | null = null
let flakes: Flake[] = []
let width = 0
let height = 0
let frame = 0
let lastTime = 0
let resizeHandler: (() => void) | null = null

function reducedMotion(): boolean {
  return typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function random(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

function createFlakes(count: number): void {
  flakes = Array.from({ length: count }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    radius: random(1.1, 3.4),
    speed: random(14, 46),
    sway: random(8, 26),
    phase: Math.random() * Math.PI * 2,
    alpha: random(0.35, 0.9),
  }))
}

function snowCount(w: number, h: number): number {
  return Math.round(Math.min(170, Math.max(60, (w * h) / 7500)))
}

function resize(): void {
  if (!canvas || !layer) return
  const rect = layer.getBoundingClientRect()
  width = Math.max(1, rect.width)
  height = Math.max(1, rect.height)
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(width * ratio)
  canvas.height = Math.round(height * ratio)
  context = canvas.getContext('2d')
  context?.setTransform(ratio, 0, 0, ratio, 0, 0)
  const wanted = snowCount(width, height)
  if (flakes.length === 0) createFlakes(wanted)
  else {
    while (flakes.length < wanted) flakes.push(makeFlake())
    flakes.length = wanted
  }
  draw(0)
}

function makeFlake(): Flake {
  return {
    x: Math.random() * width,
    y: Math.random() * height,
    radius: random(1.1, 3.4),
    speed: random(14, 46),
    sway: random(8, 26),
    phase: Math.random() * Math.PI * 2,
    alpha: random(0.35, 0.9),
  }
}

function draw(elapsed: number): void {
  if (!context) return
  context.clearRect(0, 0, width, height)
  const seconds = elapsed / 1000
  for (const flake of flakes) {
    flake.phase += flake.speed * 0.0009 * (elapsed > 0 ? 16 : 0)
    const x = flake.x + Math.sin(flake.phase + seconds * 0.9) * flake.sway
    const y = flake.y
    const glow = context.createRadialGradient(x, y, 0, x, y, flake.radius * 2.6)
    glow.addColorStop(0, `rgba(255, 255, 255, ${flake.alpha})`)
    glow.addColorStop(0.45, `rgba(214, 236, 255, ${flake.alpha * 0.45})`)
    glow.addColorStop(1, 'rgba(214, 236, 255, 0)')
    context.fillStyle = glow
    context.beginPath()
    context.arc(x, y, flake.radius * 2.6, 0, Math.PI * 2)
    context.fill()
  }
}

function step(time: number): void {
  if (!context) return
  const delta = lastTime === 0 ? 0 : Math.min(64, time - lastTime)
  lastTime = time
  if (delta > 0) {
    const seconds = delta / 1000
    for (const flake of flakes) {
      flake.y += flake.speed * seconds
      flake.phase += seconds * 1.35
      if (flake.y - flake.radius > height) {
        flake.y = -flake.radius * 3
        flake.x = Math.random() * width
      }
    }
  }
  draw(time)
  frame = requestAnimationFrame(step)
}

function buildGarlands(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('class', 'winter-garlands')
  svg.setAttribute('viewBox', '0 0 1000 170')
  svg.setAttribute('preserveAspectRatio', 'none')
  svg.setAttribute('aria-hidden', 'true')
  const swags = 5
  const span = 1000 / swags
  const bulbs: GarlandBulb[] = []
  for (let i = 0; i < swags; i++) {
    const start = i * span - span * 0.07
    const end = (i + 1) * span + span * 0.07
    const top = 4
    const sag = 88 + (i % 2) * 16
    const controlX = (start + end) / 2
    const controlY = top + sag * 1.75
    const wire = document.createElementNS(SVG_NS, 'path')
    wire.setAttribute('d', `M ${start.toFixed(1)} ${top} Q ${controlX.toFixed(1)} ${controlY.toFixed(1)} ${end.toFixed(1)} ${top}`)
    wire.setAttribute('class', 'garland-wire')
    svg.appendChild(wire)
    const count = 11
    for (let b = 0; b < count; b++) {
      const t = (b + 0.5) / count
      const rest = 1 - t
      const x = rest * rest * start + 2 * rest * t * controlX + t * t * end
      const y = rest * rest * top + 2 * rest * t * controlY + t * t * top
      bulbs.push({
        color: BULB_COLORS[(b + i * 2) % BULB_COLORS.length],
        x,
        y,
        delay: (b * 0.19 + i * 0.37) % 2.6,
      })
    }
  }
  for (const bulb of bulbs) {
    const halo = document.createElementNS(SVG_NS, 'circle')
    halo.setAttribute('cx', bulb.x.toFixed(1))
    halo.setAttribute('cy', bulb.y.toFixed(1))
    halo.setAttribute('r', '13')
    halo.setAttribute('fill', bulb.color)
    halo.setAttribute('class', 'garland-halo')
    halo.style.animationDelay = `${bulb.delay.toFixed(2)}s`
    svg.appendChild(halo)
    const dot = document.createElementNS(SVG_NS, 'circle')
    dot.setAttribute('cx', bulb.x.toFixed(1))
    dot.setAttribute('cy', bulb.y.toFixed(1))
    dot.setAttribute('r', '6.2')
    dot.setAttribute('fill', bulb.color)
    dot.setAttribute('class', 'garland-bulb')
    dot.style.animationDelay = `${bulb.delay.toFixed(2)}s`
    svg.appendChild(dot)
  }
  return svg
}

function teardown(): void {
  if (frame) cancelAnimationFrame(frame)
  frame = 0
  lastTime = 0
  if (resizeHandler) window.removeEventListener('resize', resizeHandler)
  resizeHandler = null
  layer?.remove()
  layer = null
  canvas = null
  context = null
  flakes = []
}

function setup(host: HTMLElement): void {
  layer = document.createElement('div')
  layer.className = 'winter-fx'
  layer.setAttribute('aria-hidden', 'true')
  layer.appendChild(buildGarlands())
  canvas = document.createElement('canvas')
  canvas.className = 'winter-snow'
  layer.appendChild(canvas)
  host.prepend(layer)
  resize()
  resizeHandler = () => resize()
  window.addEventListener('resize', resizeHandler)
  if (!reducedMotion()) frame = requestAnimationFrame(step)
}

/** Show or hide the decorative layer for the active palette. Safe to call
 * before the shell is mounted; the next refresh attaches it once the frame
 * element exists. */
export function syncWinterFx(enabled: boolean): void {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return
  if (!enabled) {
    if (layer) teardown()
    return
  }
  if (typeof requestAnimationFrame !== 'function') return
  const host = document.getElementById('app-frame')
  if (!host) return
  if (layer && layer.isConnected && layer.parentElement === host) return
  const hadLayer = layer !== null
  if (hadLayer) teardown()
  setup(host)
}

export function refreshWinterFx(): void {
  if (typeof document === 'undefined') return
  syncWinterFx(document.documentElement.dataset.theme === 'winter')
}
