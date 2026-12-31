// Multi-cursor collaborative reveal animation engine inspired by Winc
// Draws architectural guides, blue Figma-like selection boxes, types text via CSS.highlights,
// traces SVG chart paths, counts up numbers, and ends with a playful cursor orbit.

type Point = { x: number; y: number }
type Target = { at: Point } | { get: () => Point } | { el: Element; fx: number; fy: number; dx?: number; dy?: number }

type Tool = 'arrow' | 'cross' | 'ibeam' | 'resize' | 'pen'

interface Act {
  t0: number
  t1: number
  from: Target
  to: Target
  tool: Tool
  down?: boolean
  aim?: boolean
  bow?: number
  ease?: (t: number) => number
  path?: (progress: number, now: number) => Point
}

const ease = (p: number) => {
  const t = p ** 0.86
  return t * t * t * (10 - 15 * t + 6 * t * t)
}

const COLORS = ['blue', 'red', 'green', 'ochre', 'violet', 'pink', 'rust', 'pine', 'deep', 'olive', 'maroon']

const NAMES = ['Ada', 'Leo', 'Mia', 'Kai', 'Zoe', 'Max', 'Ivy', 'Sam', 'Noa', 'Eli', 'Rui', 'Tess', 'Jun', 'Oli']

const TOOL_SVG: Record<Tool, string> = {
  arrow: '<path class="body" d="M2 2L14 6.7L8.7 8.7L6.7 14Z"/>',
  cross:
    '<path class="rim" d="M8 2.5V13.5M2.5 8H13.5"/><circle class="rim" cx="8" cy="8" r="2.8"/><path class="ink" d="M8 2.5V13.5M2.5 8H13.5"/><circle class="ink" cx="8" cy="8" r="2.8"/>',
  ibeam: '<path class="rim" d="M6 2.5H10M6 13.5H10M8 2.5V13.5"/><path class="ink" d="M6 2.5H10M6 13.5H10M8 2.5V13.5"/>',
  resize:
    '<path class="rim" d="M4 4L12 12M4 4V7.5M4 4H7.5M12 12V8.5M12 12H8.5"/><path class="ink" d="M4 4L12 12M4 4V7.5M4 4H7.5M12 12V8.5M12 12H8.5"/>',
  pen: '<path class="body" d="M2 14L3.3 10L10.6 2.7L13.3 5.4L6 12.7Z"/>',
}

const TOOL_HOTSPOT: Record<Tool, Point> = {
  arrow: { x: 2, y: 2 },
  cross: { x: 8, y: 8 },
  ibeam: { x: 8, y: 8 },
  resize: { x: 8, y: 8 },
  pen: { x: 2, y: 14 },
}

const DEFAULT_HEADING = Math.atan2(-1, -1)

class Hand {
  el: HTMLElement
  icon: HTMLElement
  acts: Act[] = []
  free: number
  at: Target
  color: string
  name: string
  aim = false
  tool: Tool | null = null
  down = false
  heading = DEFAULT_HEADING
  pos: Point

  constructor(layer: HTMLElement, idx: number, start: Point, now: number) {
    this.color = COLORS[idx % COLORS.length]
    this.name = NAMES[idx % NAMES.length]
    this.el = document.createElement('i')
    this.el.className = `rv-hand k-${this.color}`
    this.icon = document.createElement('span')
    this.icon.className = 'rv-icon'
    const tag = document.createElement('span')
    tag.className = 'rv-tag'
    tag.textContent = this.name
    tag.style.rotate = `${(Math.random() - 0.5) * 9}deg`
    this.el.append(this.icon, tag)
    layer.append(this.el)
    this.pos = start
    this.at = { at: start }
    this.free = now
    this.setTool('arrow')
    this.place(start)
  }

  setTool(tool: Tool) {
    if (tool === this.tool) return
    this.tool = tool
    this.icon.innerHTML = `<svg viewBox="0 0 16 16">${TOOL_SVG[tool]}</svg>`
    this.el.dataset.tool = tool
    const h = TOOL_HOTSPOT[tool]
    this.icon.style.transformOrigin = `${h.x}px ${h.y}px`
  }

  place(p: Point) {
    const tool = this.tool ?? 'arrow'
    const dx = p.x - this.pos.x
    const dy = p.y - this.pos.y
    if (!this.aim) {
      this.heading = DEFAULT_HEADING
    } else if (Math.hypot(dx, dy) > 0.8) {
      const a = Math.atan2(dy, dx)
      this.heading += Math.atan2(Math.sin(a - this.heading), Math.cos(a - this.heading)) * 0.25
    }
    this.pos = p
    const h = TOOL_HOTSPOT[tool]
    const rot = tool === 'arrow' ? this.heading - DEFAULT_HEADING : 0
    this.el.style.transform = `translate(${p.x - h.x}px, ${p.y - h.y}px)`
    this.icon.style.rotate = rot ? `${rot}rad` : ''
  }

  setDown(down: boolean) {
    if (down !== this.down) {
      this.down = down
      this.el.classList.toggle('is-down', down)
    }
  }

  update(now: number, resolve: (t: Target) => Point) {
    while (this.acts.length > 1 && this.acts[0].t1 < now) this.acts.shift()
    const act = this.acts.find((a) => now < a.t1) ?? this.acts.at(-1)
    if (!act) return
    this.setTool(act.tool)
    this.setDown(Boolean(act.down) && now >= act.t0 && now < act.t1)
    this.aim = Boolean(act.aim) && now >= act.t0 && now < act.t1
    const p = Math.min(Math.max((now - act.t0) / Math.max(act.t1 - act.t0, 1), 0), 1)
    const custom = act.path?.(p, now)
    if (custom) {
      this.place(custom)
      return
    }
    const from = resolve(act.from)
    const to = resolve(act.to)
    const k = act.ease ? act.ease(p) : ease(p)
    const dx = to.x - from.x
    const dy = to.y - from.y
    const bow = (act.bow ?? 0) * Math.sin(Math.PI * k)
    this.place({ x: from.x + dx * k - dy * bow, y: from.y + dy * k + dx * bow })
  }
}

export function initReveal() {
  const root = document.documentElement
  if (!root.classList.contains('is-preparing')) return

  const speed = 0.52
  const typeMs = 50
  const frameHold = 520
  const guideHold = 600
  const textHold = 360
  const countDur = 1400
  const sweepStep = 45
  const sweepCap = 700
  const chartDur = 1300
  const titleScale = 0.46
  const idleExit = 2400
  const splashDur = 1400
  const enterDelay = 160
  const fontTimeout = 1000
  const orbitHold = 6000
  const mouseFresh = 1400
  const richTextSel = '.ill-editor p, .ill-term p'

  const CSSAny = CSS as unknown as { highlights?: Map<string, unknown> }
  const HighlightCtor = (window as unknown as { Highlight?: new () => Set<Range> }).Highlight
  const untyped = CSSAny.highlights && HighlightCtor ? new HighlightCtor() : null

  const fitts = (dist: number, width: number, k: number) => (120 + 140 * Math.log2(dist / Math.max(width, 6) + 1)) * k
  const randNorm = () => Math.sqrt(-2 * Math.log(Math.random() || 1e-9)) * Math.cos(2 * Math.PI * Math.random())
  const pauseMs = () => Math.exp(Math.log(95) + 0.35 * randNorm())
  const shift = (p: Point, dx: number, dy: number): Point => ({ x: p.x + dx, y: p.y + dy })

  const resolve = (t: Target): Point => {
    if ('at' in t) return t.at
    if ('get' in t) return t.get()
    const r = t.el.getBoundingClientRect()
    return { x: r.left + r.width * t.fx + (t.dx ?? 0), y: r.top + r.height * t.fy + (t.dy ?? 0) }
  }

  type Job = { events: Set<Evt>; drivers: Set<Drv>; hands: Set<Hand> }
  type Evt = { t: number; fn: () => void; job: Job | null }
  type Drv = { t0: number; t1: number; fn: (p: number, now: number) => void; job: Job | null }

  const events: Evt[] = []
  const drivers: Drv[] = []
  const hands: Hand[] = []
  const leaving: { hand: Hand; gone: number }[] = []
  const idleMap = new Map<Hand, { since: number; next: number }>()
  let running = false
  let activeJob: Job | null = null
  let handLayer: HTMLElement
  let handId = 0
  let lastScroll = -Infinity
  let mouse: Point | null = null
  let mouseAt = 0
  let orbitState: {
    until: number
    start: number
    hands: Hand[]
    orbits: { r: number; speed: number; phase: number; lag: number }[]
  } | null = null
  let lastOrbitTick = 0
  let remaining = 0
  let splashEnd = 0
  let lastFinish = 0

  const maxHands = () => Math.round(Math.min(Math.max((innerWidth * innerHeight) / 110000, 4), 14))

  const edgePoint = (p: Point): Point => {
    const dists = [p.x, innerWidth - p.x, p.y, innerHeight - p.y]
    const i = dists.indexOf(Math.min(...dists))
    const cx = Math.min(Math.max(p.x, 0), innerWidth)
    const cy = Math.min(Math.max(p.y, 0), innerHeight)
    return [
      { x: -40, y: cy },
      { x: innerWidth + 40, y: cy },
      { x: cx, y: -40 },
      { x: cx, y: innerHeight + 40 },
    ][i]
  }

  const wake = () => {
    if (!running) {
      running = true
      requestAnimationFrame(tick)
    }
  }

  const at = (t: number, fn: () => void) => {
    const ev: Evt = { t, fn, job: activeJob }
    events.push(ev)
    activeJob?.events.add(ev)
    wake()
  }

  const drive = (t0: number, t1: number, fn: (p: number, now: number) => void) => {
    const dr: Drv = { t0, t1, fn, job: activeJob }
    drivers.push(dr)
    activeJob?.drivers.add(dr)
    wake()
  }

  const pickHand = (p: Point, when: number, exclude: Hand[] = []): Hand => {
    const now = performance.now()
    let best: Hand | null = null
    let bestT = Infinity
    for (const h of hands) {
      if (exclude.includes(h)) continue
      const hp = resolve(h.at)
      const eta = Math.max(Math.max(h.free, now) + fitts(Math.hypot(p.x - hp.x, p.y - hp.y), 24, speed), when)
      if (eta < bestT) {
        best = h
        bestT = eta
      }
    }
    const penalty = hands.length < maxHands() ? 120 : hands.length < maxHands() + 6 ? 450 : Infinity
    if (penalty < Infinity) {
      const ep = edgePoint(p)
      const eta = Math.max(now + fitts(Math.hypot(p.x - ep.x, p.y - ep.y), 24, speed), when)
      if (!best || eta + penalty < bestT) {
        const h = new Hand(handLayer, handId++, ep, now)
        hands.push(h)
        activeJob?.hands.add(h)
        idleMap.delete(h)
        return h
      }
    }
    const chosen = best!
    activeJob?.hands.add(chosen)
    idleMap.delete(chosen)
    return chosen
  }

  const moveTo = (hand: Hand, target: Target, when: number, width: number, tool: Tool = 'arrow') => {
    const now = performance.now()
    const fromP = resolve(hand.at)
    const toP = resolve(target)
    const dist = Math.hypot(toP.x - fromP.x, toP.y - fromP.y)
    const start = Math.max(hand.free, now, when - fitts(dist, width, speed) * 1.2)
    if (dist < 2) {
      hand.free = start
      return start
    }
    const bow = (Math.random() < 0.5 ? -1 : 1) * (0.03 + Math.random() * 0.05)
    const end = start + fitts(dist, width, speed)
    hand.acts.push({ t0: start, t1: end, from: hand.at, to: target, tool, bow })
    hand.at = target
    hand.free = end
    return end
  }

  const hold = (hand: Hand, t0: number, t1: number, tool: Tool, down = false) => {
    hand.acts.push({ t0, t1, from: hand.at, to: hand.at, tool, down })
    hand.free = Math.max(hand.free, t1)
  }

  const drag = (
    hand: Hand,
    to: Target,
    t0: number,
    t1: number,
    tool: Tool,
    down = false,
    easeFn?: (t: number) => number,
  ) => {
    hand.acts.push({ t0, t1, from: hand.at, to, tool, down, ease: easeFn, bow: 0 })
    hand.at = to
    hand.free = Math.max(hand.free, t1)
  }

  const dismiss = (hand: Hand, now: number) => {
    const from = hand.pos
    const to = edgePoint(from)
    const end = now + fitts(Math.hypot(to.x - from.x, to.y - from.y), 40, speed) * 1.1
    hand.acts = [
      {
        t0: now,
        t1: end,
        from: { at: from },
        to: { at: to },
        tool: 'arrow',
        bow: 0.06 * (Math.random() < 0.5 ? -1 : 1),
      },
    ]
    leaving.push({ hand, gone: end + 50 })
  }

  const startOrbit = (now: number) => {
    if (!mouse) return
    const list = [...hands]
    while (list.length < Math.min(5, maxHands())) {
      const h = new Hand(handLayer, handId++, edgePoint(mouse), now)
      hands.push(h)
      list.push(h)
    }
    for (const extra of list.splice(7)) {
      hands.splice(hands.indexOf(extra), 1)
      dismiss(extra, now)
    }
    for (const h of list) {
      h.acts = []
      h.setTool('arrow')
      h.setDown(false)
      h.aim = true
      idleMap.delete(h)
    }
    const orbits = list.map((_, i) => ({
      r: 28 + Math.random() * 34,
      speed: (0.0018 + Math.random() * 0.0016) * (i % 4 === 3 ? -1 : 1),
      phase: (i / list.length) * Math.PI * 2,
      lag: 120 + Math.random() * 240,
    }))
    orbitState = { until: now + orbitHold, start: now, hands: list, orbits }
  }

  const tick = (now: number) => {
    for (let i = events.length - 1; i >= 0; i--) {
      if (events[i].t > now) continue
      const ev = events[i]
      events.splice(i, 1)
      ev.job?.events.delete(ev)
      ev.fn()
    }
    for (let i = drivers.length - 1; i >= 0; i--) {
      const dr = drivers[i]
      if (now < dr.t0) continue
      const p = Math.min((now - dr.t0) / Math.max(dr.t1 - dr.t0, 1), 1)
      dr.fn(p, now)
      if (p >= 1) {
        drivers.splice(i, 1)
        dr.job?.drivers.delete(dr)
      }
    }

    if (orbitState && mouse) {
      const dt = Math.min(now - (lastOrbitTick || now), 50)
      lastOrbitTick = now
      if (now > orbitState.until || now - mouseAt > mouseFresh) {
        const list = orbitState.hands
        orbitState = null
        for (const h of list) {
          const idx = hands.indexOf(h)
          if (idx >= 0) hands.splice(idx, 1)
          h.at = { at: h.pos }
          dismiss(h, now)
        }
      } else {
        orbitState.hands.forEach((h, i) => {
          const o = orbitState!.orbits[i]
          const angle = o.phase + o.speed * (now - orbitState!.start)
          const tx = mouse!.x + Math.cos(angle) * o.r
          const ty = mouse!.y + Math.sin(angle) * o.r * 0.85
          const k = 1 - Math.exp(-dt / o.lag)
          h.place({ x: h.pos.x + (tx - h.pos.x) * k, y: h.pos.y + (ty - h.pos.y) * k })
        })
      }
    } else {
      for (const h of hands) h.update(now, resolve)
    }

    for (let i = hands.length - 1; i >= 0 && !orbitState; i--) {
      const h = hands[i]
      const busyUntil = Math.max(h.free, h.acts.at(-1)?.t1 ?? 0)
      if (busyUntil > now) continue
      let rec = idleMap.get(h)
      if (!rec) {
        rec = { since: busyUntil, next: now + 600 + Math.random() * 900 }
        idleMap.set(h, rec)
        h.acts.push({ t0: now, t1: now + 1, from: h.at, to: h.at, tool: 'arrow' })
      }
      const p = h.pos
      const offscreen = p.x < 0 || p.y < 0 || p.x > innerWidth || p.y > innerHeight
      if (now - rec.since > idleExit || offscreen || now - lastScroll < 250) {
        hands.splice(i, 1)
        idleMap.delete(h)
        dismiss(h, now)
      } else if (now >= rec.next) {
        rec.next = now + 1200 + Math.random() * 1400
        if (Math.random() <= 0.2) {
          const ang = Math.random() * Math.PI * 2
          const r = 18 + Math.random() * 42
          h.at = { at: p }
          const end = now + 700 + Math.random() * 400
          h.acts.push({
            t0: now,
            t1: end,
            from: h.at,
            to: { at: { x: p.x + Math.cos(ang) * r, y: p.y + Math.sin(ang) * r } },
            tool: 'arrow',
            bow: 0.12,
          })
          h.at = h.acts.at(-1)!.to
          h.free = end
        }
      }
    }

    for (let i = leaving.length - 1; i >= 0; i--) {
      const { hand, gone } = leaving[i]
      hand.update(now, resolve)
      if (now >= gone) {
        hand.el.remove()
        leaving.splice(i, 1)
      }
    }

    running = events.length > 0 || drivers.length > 0 || hands.length > 0 || leaving.length > 0
    if (running) requestAnimationFrame(tick)
  }

  const flushJob = (job: Job) => {
    const now = performance.now()
    for (const d of job.drivers) {
      const idx = drivers.indexOf(d)
      if (idx >= 0) drivers.splice(idx, 1)
      d.fn(1, now)
    }
    const evs = [...job.events].sort((a, b) => a.t - b.t)
    for (const e of evs) {
      const idx = events.indexOf(e)
      if (idx >= 0) events.splice(idx, 1)
    }
    for (const e of evs) e.fn()
    for (const h of job.hands) {
      if (hands.includes(h)) {
        h.acts = []
        h.at = { at: h.pos }
        h.free = now
      }
    }
  }

  addEventListener(
    'scroll',
    () => {
      lastScroll = performance.now()
    },
    { passive: true },
  )
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'mouse') {
        mouse = { x: e.clientX, y: e.clientY }
        mouseAt = performance.now()
      }
    },
    { passive: true },
  )

  type Leaf = {
    el: HTMLElement
    chars: string[]
    rest?: Range
    nodes?: Text[]
    shown: number
    hand: boolean
    framed: boolean
  }

  type Bucket = {
    frames: HTMLElement[]
    leaves: Leaf[]
    counts: HTMLElement[]
    lights: HTMLElement[]
    lines: SVGPathElement[]
  }

  const topFrames = (arr: HTMLElement[]) => arr.filter((el) => !arr.some((p) => p !== el && p.contains(el)))
  const fmtCount = (n: number, raw: string) => n.toFixed(raw.split('.')[1]?.length ?? 0)

  const makeBox = (layer: HTMLElement, extra = '') => {
    const box = document.createElement('div')
    box.className = `rv-frame ${extra}`
    box.style.display = 'none'
    const badge = document.createElement('span')
    badge.className = 'rv-badge'
    box.append(
      ...['tl', 'tr', 'bl', 'br'].map((c) => Object.assign(document.createElement('i'), { className: c })),
      badge,
    )
    layer.append(box)
    return { box, badge }
  }

  const placeBox = (sec: HTMLElement, box: HTMLElement, l: number, t: number, w: number, h: number) => {
    const r = sec.getBoundingClientRect()
    box.style.cssText = `left:${l - r.left}px;top:${t - r.top}px;width:${w}px;height:${h}px`
  }

  const fadeOut = (el: HTMLElement) => {
    el.classList.add('rv-leaving')
    setTimeout(() => el.remove(), 800)
  }

  const findCharPos = (leaf: Leaf, n: number): [Text, number] | null => {
    const nodes = leaf.nodes ?? (leaf.el.firstChild instanceof Text ? [leaf.el.firstChild] : [])
    let rem = leaf.chars.slice(0, n).join('').length
    for (let i = 0; i < nodes.length; i++) {
      if (rem < nodes[i].length || i === nodes.length - 1) return [nodes[i], Math.min(rem, nodes[i].length)]
      rem -= nodes[i].length
    }
    return null
  }

  const showChars = (leaf: Leaf, n: number) => {
    if (n === leaf.shown) return
    leaf.shown = n
    const done = n >= leaf.chars.length
    if (leaf.rest && untyped) {
      if (done) {
        untyped.delete(leaf.rest)
        return
      }
      const pos = findCharPos(leaf, n)
      if (pos) leaf.rest.setStart(pos[0], pos[1])
    } else {
      leaf.el.style.clipPath = done ? '' : `inset(0 ${(1 - n / leaf.chars.length) * 100}% 0 0)`
    }
  }

  const buildTypeSchedule = (chars: string[]) => {
    const steps: { t: number; n: number }[] = []
    let t = 0
    for (let i = 0; i < chars.length; i++) {
      const prev = chars[i - 1] ?? ' '
      let dt = Math.exp(Math.log(typeMs) + 0.35 * randNorm())
      if (/\s/.test(prev)) dt *= 1.45
      if (/[,.;:!?，。；：！？、]/.test(prev)) dt *= 1.8
      t += dt
      steps.push({ t, n: i + 1 })
    }
    const scale = Math.min(Math.max(t / 1100, 1), 4)
    return steps.map((s) => ({ t: s.t / scale, n: s.n }))
  }

  const prepareSection = (sec: HTMLElement): Bucket => {
    const frames = [...sec.querySelectorAll<HTMLElement>('[data-frame]')]
    for (const f of frames) f.classList.add('rv-hidden')

    const counts = [...sec.querySelectorAll<HTMLElement>('[data-count]')]
    for (const c of counts) {
      c.style.display = 'inline-block'
      c.style.minWidth = `${c.getBoundingClientRect().width}px`
      c.textContent = fmtCount(0, c.dataset.count ?? '0')
    }

    const lights = [...sec.querySelectorAll<HTMLElement>('[data-highlight]')]
    for (const l of lights) l.classList.add('rv-unlit')

    const lines = [...sec.querySelectorAll<SVGPathElement>('.chart .line')]
    for (const ln of lines) {
      ln.style.clipPath = 'inset(0 100% 0 0)'
      ln.parentElement?.querySelector('.area')?.classList.add('rv-unlit-area')
    }

    const leaves: Leaf[] = []
    if (untyped) {
      for (const el of sec.querySelectorAll<HTMLElement>(richTextSel)) {
        const text = el.textContent ?? ''
        if (text.trim() === '') continue
        const nodes: Text[] = []
        const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
        while (tw.nextNode()) nodes.push(tw.currentNode as Text)
        const range = document.createRange()
        range.selectNodeContents(el)
        untyped.add(range)
        leaves.push({
          el,
          chars: Array.from(text),
          rest: range,
          nodes,
          shown: 0,
          hand: true,
          framed: !el.closest('.winc-ui'),
        })
      }
      for (const el of sec.querySelectorAll<HTMLElement>('*')) {
        if (
          el.children.length > 0 ||
          el.closest(`[data-instant], [data-count], svg, .app-editor-mount, ${richTextSel}`)
        ) {
          continue
        }
        const text = el.textContent ?? ''
        if (text.trim() === '') continue
        const range = document.createRange()
        range.selectNodeContents(el)
        untyped.add(range)
        const isProse = !el.closest('.winc-ui')
        if (isProse && el.matches('h1, h2') && !el.matches('[data-slot]')) {
          el.style.transformOrigin = '0 0'
          el.style.scale = String(titleScale)
        }
        leaves.push({ el, chars: Array.from(text), rest: range, shown: 0, hand: isProse, framed: isProse })
      }
    }

    return { frames, leaves, counts, lights, lines }
  }

  const drawGuide = (sec: HTMLElement, layer: HTMLElement, horiz: boolean, from: Target, to: Target) => {
    const now = performance.now()
    const g = document.createElement('i')
    g.className = horiz ? 'rv-guide rv-across' : 'rv-guide'
    g.style.display = 'none'
    layer.append(g)
    const h = pickHand(resolve(from), now)
    const arr = moveTo(h, from, now, 10, 'cross')
    const start = arr + pauseMs()
    const p1 = resolve(from)
    const p2 = resolve(to)
    const end = start + fitts(Math.hypot(p2.x - p1.x, p2.y - p1.y), 40, speed) * 1.25
    hold(h, arr, start, 'cross')
    drag(h, to, start, end, 'cross', true, ease)
    hold(h, end, end + 70, 'cross')
    const rect = () => sec.getBoundingClientRect()
    drive(start, end, () => {
      const a = resolve(from)
      const cur = h.pos
      g.style.cssText = horiz
        ? `top:${a.y - rect().top}px;left:${a.x - rect().left}px;width:${Math.max(cur.x - a.x, 0)}px`
        : `left:${a.x - rect().left}px;top:${a.y - rect().top}px;height:${Math.max(cur.y - a.y, 0)}px`
    })
    at(end, () => {
      const a = resolve(from)
      g.style.cssText = horiz ? `top:${a.y - rect().top}px` : `left:${a.x - rect().left}px`
      g.classList.add('is-full')
    })
    at(end + guideHold + 500, () => fadeOut(g))
  }

  const drawSectionGuides = (sec: HTMLElement, layer: HTMLElement) => {
    const wrap = sec.querySelector<HTMLElement>('.wrap')
    if (!wrap) return
    const cs = getComputedStyle(wrap)
    const xOf = (idx: number) => {
      const r = wrap.getBoundingClientRect()
      return idx === 0 ? r.left + parseFloat(cs.paddingLeft) : r.right - parseFloat(cs.paddingRight)
    }
    const bounds = () => {
      const r = sec.getBoundingClientRect()
      return {
        top: Math.max(r.top, 0) + 3,
        bottom: Math.min(r.bottom, innerHeight) - 3,
        left: Math.max(r.left, 0) + 3,
        right: Math.min(r.right, innerWidth) - 3,
      }
    }
    for (const idx of [0, 1]) {
      drawGuide(
        sec,
        layer,
        false,
        { get: () => ({ x: xOf(idx), y: bounds().top }) },
        { get: () => ({ x: xOf(idx), y: bounds().bottom }) },
      )
    }
    const heading = sec.querySelector<HTMLElement>('h1, h2')
    if (heading && heading.getClientRects().length > 0) {
      const topY = () => heading.getBoundingClientRect().top
      drawGuide(
        sec,
        layer,
        true,
        { get: () => ({ x: bounds().left, y: topY() }) },
        { get: () => ({ x: bounds().right, y: topY() }) },
      )
    }
  }

  const animateFrame = (sec: HTMLElement, layer: HTMLElement, el: HTMLElement, when: number) => {
    const r = el.getBoundingClientRect()
    if (r.width === 0 && r.height === 0) {
      at(when, () => el.classList.remove('rv-hidden'))
      return when
    }
    const tl: Target = { el, fx: 0, fy: 0 }
    const h = pickHand(resolve(tl), when)
    const arr = moveTo(h, tl, when, Math.min(r.width, r.height, 48), 'cross')
    const start = Math.max(arr + pauseMs(), when)
    const end = start + Math.min(Math.max(170 + 105 * Math.log2(Math.hypot(r.width, r.height) / 24 + 1), 260), 700)
    hold(h, arr, start, 'cross')
    drag(h, { el, fx: 1, fy: 1 }, start, end, 'cross', true, ease)
    hold(h, end, end + 70, 'cross')
    const { box, badge } = makeBox(layer)
    drive(start, end, (p) => {
      const k = ease(p)
      const cur = el.getBoundingClientRect()
      placeBox(sec, box, cur.left, cur.top, cur.width * k, cur.height * k)
      badge.textContent = `${Math.round(el.offsetWidth * k)} × ${Math.round(el.offsetHeight * k)}`
    })
    at(end, () => {
      el.classList.remove('rv-hidden')
      el.classList.add('rv-arrive')
      el.addEventListener('animationend', () => el.classList.remove('rv-arrive'), { once: true })
    })
    at(end + frameHold, () => fadeOut(box))
    return end
  }

  const animateLeaf = (sec: HTMLElement, layer: HTMLElement, leaf: Leaf, when: number) => {
    const target: Target = {
      get: () => {
        const range = document.createRange()
        range.selectNodeContents(leaf.el)
        const rect = range.getClientRects()[0] ?? leaf.el.getBoundingClientRect()
        return { x: rect.left + 1, y: rect.top + rect.height / 2 }
      },
    }
    const h = pickHand(resolve(target), when)
    const arr = moveTo(h, target, when, 20, 'ibeam')
    const start = Math.max(arr + pauseMs(), when)
    hold(h, arr, start, 'ibeam', false)
    hold(h, start, start + 90, 'ibeam', true)
    const sched = buildTypeSchedule(leaf.chars)
    const end = start + 90 + (sched.at(-1)?.t ?? 0)
    const drift = 14 + 6 * randNorm()
    drag(
      h,
      { get: () => shift(resolve(target), drift, 18) },
      start + 160,
      Math.max(start + 700, end - 200),
      'ibeam',
      false,
    )

    const boxObj = leaf.framed ? makeBox(layer, 'rv-text') : null
    const syncBox = () => {
      if (!boxObj) return
      const range = document.createRange()
      range.selectNodeContents(leaf.el)
      const r = range.getBoundingClientRect()
      placeBox(sec, boxObj.box, r.left - 2, r.top - 1, r.width + 4, r.height + 2)
      boxObj.badge.textContent = `${Math.round(r.width)} × ${Math.round(r.height)}`
    }

    drive(start + 90, end, (p, now) => {
      let idx = -1
      while (idx + 1 < sched.length && sched[idx + 1].t <= now - start - 90) idx++
      showChars(leaf, p < 1 ? (sched[idx]?.n ?? 0) : leaf.chars.length)
      syncBox()
    })

    if (boxObj && leaf.el.style.scale) {
      const range = document.createRange()
      range.selectNodeContents(leaf.el)
      const corner: Target = {
        get: () => {
          const r = range.getBoundingClientRect()
          return { x: r.right + 2, y: r.bottom + 1 }
        },
      }
      const rArr = moveTo(h, corner, end, 10, 'resize')
      const rStart = Math.max(rArr, end) + pauseMs()
      const rEnd = rStart + 520
      hold(h, rArr, rStart, 'resize')
      drag(h, corner, rStart, rEnd, 'resize', true, () => 1)
      hold(h, rEnd, rEnd + 80, 'resize')
      drive(rStart, rEnd, (p) => {
        leaf.el.style.scale = String(titleScale + (1 - titleScale) * ease(p))
        syncBox()
      })
      at(rEnd, () => {
        leaf.el.style.scale = ''
        leaf.el.style.transformOrigin = ''
      })
      at(rEnd + textHold, () => fadeOut(boxObj.box))
      return rEnd
    }

    if (boxObj) at(end + textHold, () => fadeOut(boxObj.box))
    return end
  }

  const animateChartLine = (path: SVGPathElement, when: number) => {
    const total = path.getTotalLength()
    const pts = Array.from({ length: 97 }, (_, i) => path.getPointAtLength((total * i) / 96))
    const vbW = path.ownerSVGElement?.viewBox.baseVal.width || 1
    const sample = (t: number): Point => {
      const f = t * (pts.length - 1)
      const idx = Math.min(Math.floor(f), pts.length - 2)
      const a = pts[idx]
      const b = pts[idx + 1]
      const x = a.x + (b.x - a.x) * (f - idx)
      const y = a.y + (b.y - a.y) * (f - idx)
      const ctm = path.getScreenCTM()
      return ctm ? { x: ctm.a * x + ctm.c * y + ctm.e, y: ctm.b * x + ctm.d * y + ctm.f } : { x, y }
    }
    const startT: Target = { get: () => sample(0) }
    const h = pickHand(resolve(startT), when)
    const arr = moveTo(h, startT, when, 12, 'pen')
    const start = Math.max(arr + pauseMs(), when)
    const end = start + chartDur
    hold(h, arr, start, 'pen')
    const smooth = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2
    h.acts.push({
      t0: start,
      t1: end,
      from: startT,
      to: startT,
      tool: 'pen',
      down: true,
      path: (p) => sample(smooth(p)),
    })
    h.at = { get: () => sample(1) }
    h.free = end
    drive(start, end, (p) => {
      const f = smooth(p) * (pts.length - 1)
      const idx = Math.min(Math.floor(f), pts.length - 2)
      const x = pts[idx].x + (pts[idx + 1].x - pts[idx].x) * (f - idx)
      path.style.clipPath = p < 1 ? `inset(0 ${(1 - x / vbW) * 100}% 0 0)` : ''
    })
    at(end, () => path.parentElement?.querySelector('.area')?.classList.remove('rv-unlit-area'))
    return end
  }

  const runBucket = (sec: HTMLElement, layer: HTMLElement, bucket: Bucket, startAt: number) => {
    const doneMap = new Map<HTMLElement, number>()
    const parentEnd = (el: Element) => {
      let parent: HTMLElement | undefined
      for (let i = bucket.frames.length - 1; i >= 0; i--) {
        const f = bucket.frames[i]
        if (f !== el && f.contains(el)) {
          parent = f
          break
        }
      }
      return parent ? (doneMap.get(parent) ?? startAt) : startAt
    }

    for (const f of bucket.frames) doneMap.set(f, animateFrame(sec, layer, f, parentEnd(f) + 60))
    let end = Math.max(startAt, ...doneMap.values())

    for (const leaf of bucket.leaves) {
      const when = parentEnd(leaf.el) + (leaf.hand ? 80 : 0)
      if (leaf.hand) {
        if (leaf.el.getClientRects().length === 0) {
          at(when, () => showChars(leaf, leaf.chars.length))
        } else {
          end = Math.max(end, animateLeaf(sec, layer, leaf, when))
        }
      } else {
        const dur = Math.min(Math.max(leaf.chars.length * 34, 260), 1200)
        drive(when, when + dur, (p) => showChars(leaf, Math.round(p * leaf.chars.length)))
        end = Math.max(end, when + dur)
      }
    }

    for (const c of bucket.counts) {
      const when = parentEnd(c)
      const raw = c.dataset.count ?? '0'
      const target = Number(raw)
      drive(when, when + countDur, (p) => {
        c.textContent = p < 1 ? fmtCount(target * (1 - (1 - p) ** 4), raw) : raw
      })
      end = Math.max(end, when + countDur)
    }

    for (const ln of bucket.lines) {
      end = Math.max(end, animateChartLine(ln, parentEnd(ln) + 100))
    }

    const step = bucket.lights.length > 1 ? Math.min(sweepStep, sweepCap / (bucket.lights.length - 1)) : 0
    bucket.lights.forEach((el, i) => {
      at(end + 120 + i * step, () => el.classList.replace('rv-unlit', 'rv-lit'))
    })

    return end + 120 + Math.max(bucket.lights.length - 1, 0) * step
  }

  const markDone = (finishAt: number) => {
    lastFinish = Math.max(lastFinish, finishAt)
    if (--remaining <= 0) {
      at(lastFinish + 500, () => {
        if (mouse && performance.now() - mouseAt < mouseFresh) startOrbit(performance.now())
      })
    }
  }

  const observeEnter = (els: HTMLElement[], cb: (el: HTMLElement) => void) => {
    const timers = new Map<Element, number>()
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          clearTimeout(timers.get(entry.target))
          if (!entry.isIntersecting) continue
          const target = entry.target as HTMLElement
          timers.set(
            target,
            window.setTimeout(() => {
              io.unobserve(target)
              cb(target)
            }, enterDelay),
          )
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    )
    for (const el of els) io.observe(el)
  }

  const splashIntro = (splash: HTMLElement) => {
    const now = performance.now()
    const end = now + splashDur
    splashEnd = end - 150
    const count = Math.min(maxHands(), 8)
    for (let i = 0; i < count; i++) {
      const radiusK = 0.8 + Math.random() * 0.55
      const angSpeed = (0.0024 + Math.random() * 0.0014) * (i % 4 === 3 ? -1 : 1)
      const phase = (i / count) * Math.PI * 2 + Math.random() * 0.5
      const orbitPos = (t: number): Point => {
        const r = splash.getBoundingClientRect()
        const a = phase + angSpeed * (t - now)
        return {
          x: r.left + r.width / 2 + Math.cos(a) * r.width * radiusK,
          y: r.top + r.height / 2 + Math.sin(a) * r.height * radiusK * 0.82,
        }
      }
      const p0 = orbitPos(now)
      const far = Math.max(innerWidth, innerHeight)
      const startP = { x: p0.x + Math.cos(phase) * far, y: p0.y + Math.sin(phase) * far }
      const flyIn = 380 + Math.random() * 180
      const h = new Hand(handLayer, handId++, startP, now)
      hands.push(h)
      h.acts.push({
        t0: now,
        t1: end,
        from: h.at,
        to: h.at,
        tool: 'arrow',
        aim: true,
        path: (_, t) => {
          const dst = orbitPos(t)
          const k = ease(Math.min((t - now) / flyIn, 1))
          return { x: startP.x + (dst.x - startP.x) * k, y: startP.y + (dst.y - startP.y) * k }
        },
      })
      h.at = { get: () => orbitPos(end) }
      h.free = end
    }
    wake()
  }

  const start = () => {
    if (untyped && CSSAny.highlights) CSSAny.highlights.set('rv-untyped', untyped)
    handLayer = document.createElement('div')
    handLayer.className = 'rv-hands'
    handLayer.setAttribute('aria-hidden', 'true')
    document.body.append(handLayer)

    const map = new Map<HTMLElement, Bucket>()
    for (const sec of document.querySelectorAll<HTMLElement>('[data-section]')) {
      map.set(sec, prepareSection(sec))
    }

    root.classList.remove('is-preparing')
    remaining = [...map.values()].reduce((acc, b) => acc + 1 + topFrames(b.frames).length, 0)

    const splash = document.querySelector<HTMLElement>('.splash')
    if (splash && splash.getBoundingClientRect().bottom > 0 && scrollY < innerHeight / 2) {
      splashIntro(splash)
    }

    observeEnter([...map.keys()], (sec) => {
      const bucket = map.get(sec)!
      const layer = document.createElement('div')
      layer.className = 'rv-layer'
      sec.append(layer)
      drawSectionGuides(sec, layer)

      const tops = topFrames(bucket.frames)
      const groups = new Map<HTMLElement | null, Bucket>()
      const getGroup = (el: Element) => {
        const host = tops.find((t) => t.contains(el)) ?? null
        let g = groups.get(host)
        if (!g) {
          g = { frames: [], leaves: [], counts: [], lights: [], lines: [] }
          groups.set(host, g)
        }
        return g
      }

      for (const f of bucket.frames) getGroup(f).frames.push(f)
      for (const l of bucket.leaves) getGroup(l.el).leaves.push(l)
      for (const c of bucket.counts) getGroup(c).counts.push(c)
      for (const l of bucket.lights) getGroup(l).lights.push(l)
      for (const ln of bucket.lines) getGroup(ln).lines.push(ln)

      const jobMap = new Map<Element, Job>()
      const exitIO = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          const j = jobMap.get(entry.target)
          if (!entry.isIntersecting && j) {
            exitIO.unobserve(entry.target)
            jobMap.delete(entry.target)
            flushJob(j)
          }
        }
      })

      const trigger = (g: Bucket | undefined, target?: HTMLElement) => {
        const startAt = Math.max(performance.now() + Number(target?.dataset.revealDelay ?? 0), splashEnd)
        if (!g) {
          markDone(startAt)
          return
        }
        activeJob = { events: new Set(), drivers: new Set(), hands: new Set() }
        jobMap.set(target ?? sec, activeJob)
        exitIO.observe(target ?? sec)
        markDone(runBucket(sec, layer, g, startAt))
        activeJob = null
      }

      trigger(groups.get(null))
      observeEnter(tops, (el) => trigger(groups.get(el), el))
    })
  }

  void document.body.offsetHeight
  Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, fontTimeout))]).then(start)
}
