import { initReveal } from './reveal'
import { initHeroEditor } from './hero-editor'

// 1. Dynamic horizontal hatch divider bands matching Winc
const hatch = document.querySelector<HTMLElement>('.hatch')
if (hatch) {
  const syncBands = () => {
    const probe = document.createElement('div')
    probe.style.cssText = 'position:absolute;visibility:hidden;width:var(--inset)'
    document.body.append(probe)
    const band = probe.getBoundingClientRect().width
    probe.remove()
    const stops = [
      ...document.querySelectorAll<HTMLElement>('main > [data-section] + [data-section], .foot'),
    ]
      .map((el) => el.getBoundingClientRect().top + scrollY)
      .flatMap((y) => [
        `transparent ${y - band / 2}px`,
        `#000 ${y - band / 2}px`,
        `#000 ${y + band / 2}px`,
        `transparent ${y + band / 2}px`,
      ])
    hatch.style.setProperty('--hbands', `linear-gradient(to bottom, ${stops.join(', ')})`)
  }
  new ResizeObserver(syncBands).observe(document.body)
  syncBands()
}

// 2. Sticky auto-hiding top bar + Day/Night theme switcher
const root = document.documentElement
const lightBtn = document.querySelector<HTMLButtonElement>('.light')
const syncLightLabel = () => {
  if (!lightBtn) return
  const label = root.dataset.theme === 'night' ? (lightBtn.dataset.day ?? '切换到日间') : (lightBtn.dataset.night ?? '切换到夜间')
  lightBtn.setAttribute('aria-label', label)
  lightBtn.title = label
}

const bar = document.querySelector<HTMLElement>('.bar')
if (bar) {
  const hoverZone = 56
  let pointerNearTop = false
  let prevScroll = scrollY
  let scrollingUp = false

  const syncBar = () => {
    bar.classList.toggle('is-scrolled', scrollY > 8)
    const show =
      !(scrollY > innerHeight * 0.2) ||
      pointerNearTop ||
      scrollingUp ||
      bar.querySelector(':focus-visible') !== null
    bar.classList.toggle('is-hidden', !show)
  }

  addEventListener(
    'scroll',
    () => {
      if (matchMedia('(hover: none)').matches) {
        const dy = scrollY - prevScroll
        if (Math.abs(dy) > 4) scrollingUp = dy < 0
      }
      prevScroll = scrollY
      syncBar()
    },
    { passive: true },
  )

  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return
    const threshold = bar.classList.contains('is-hidden') ? hoverZone : bar.offsetHeight + 12
    const near = e.clientY < threshold
    if (near !== pointerNearTop) {
      pointerNearTop = near
      syncBar()
    }
  })

  document.documentElement.addEventListener('mouseleave', () => {
    pointerNearTop = false
    syncBar()
  })

  bar.addEventListener('focusin', syncBar)
  bar.addEventListener('focusout', () => setTimeout(syncBar))
  addEventListener('resize', syncBar)
  syncBar()
}

const syncFeedbackTheme = () => {
  const widgetTheme = root.dataset.theme === 'night' ? 'dark' : 'light'
  window.dispatchEvent(
    new CustomEvent('kf-feedback:config', {
      detail: { theme: widgetTheme, lang: 'zh-CN' },
    }),
  )
}

lightBtn?.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'night' ? 'day' : 'night'
  const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (metaTheme) metaTheme.content = getComputedStyle(root).getPropertyValue('--paper').trim()
  try {
    localStorage.setItem('v5md-site-theme', root.dataset.theme)
  } catch {
    // ignore storage errors
  }
  syncLightLabel()
  syncFeedbackTheme()
})
syncLightLabel()

// Ensure deferred feedback widget receives initial light/dark theme after mounting
window.addEventListener('load', () => {
  syncFeedbackTheme()
  setTimeout(syncFeedbackTheme, 300)
})

// 3. Auto-cycling Theme Showcase
for (const showcase of document.querySelectorAll<HTMLElement>('[data-themes]')) {
  const items = [...showcase.querySelectorAll<HTMLButtonElement>('.theme-item')]
  const layers = [...showcase.querySelectorAll<HTMLElement>('.tp-layer')]
  let current = 0
  let timer = 0
  let userPicked = false

  const select = (idx: number) => {
    current = idx
    items.forEach((btn, i) => {
      btn.classList.toggle('on', i === idx)
      btn.setAttribute('aria-pressed', String(i === idx))
    })
    layers.forEach((layer, i) => layer.classList.toggle('on', i === idx))
  }

  const stopCycle = () => {
    clearInterval(timer)
    timer = 0
    showcase.classList.remove('is-cycling')
  }

  const startCycle = () => {
    if (timer || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    showcase.classList.add('is-cycling')
    const pulse = () => {
      showcase.classList.remove('is-cycling')
      void showcase.offsetWidth
      showcase.classList.add('is-cycling')
    }
    pulse()
    timer = window.setInterval(() => {
      select((current + 1) % items.length)
      pulse()
    }, 3600)
  }

  items.forEach((btn, i) => {
    btn.addEventListener('click', () => {
      userPicked = true
      stopCycle()
      select(i)
    })
  })

  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !userPicked) startCycle()
    else stopCycle()
  }).observe(showcase)
}

// 4. Click-to-copy install commands
for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
  btn.addEventListener('click', async () => {
    const cmd = btn.dataset.copy ?? ''
    if (!cmd) return
    try {
      await navigator.clipboard.writeText(cmd)
      const prev = btn.textContent
      btn.textContent = '✓ 已复制到剪贴板'
      setTimeout(() => {
        btn.textContent = prev
      }, 1500)
    } catch {
      // fallback: ignore
    }
  })
}

// 5. Mount real interactive v5md editor in Hero + start collaborative reveal animation
initHeroEditor()
initReveal()
