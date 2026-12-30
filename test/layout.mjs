// Read-only checks. Include intermediate widths where navigation or reading panes change.
import assert from 'node:assert/strict'
import { launch } from './engine.mjs'
const base = process.env.FOLIO_PUBLIC_URL || 'http://127.0.0.1:4173/'
const origin = new URL(base)
assert(['127.0.0.1', 'localhost'].includes(origin.hostname) || origin.protocol === 'https:')
const widths = [
  320, 360, 390, 414, 540, 550, 551, 600, 660, 661, 680, 710, 740, 741, 760, 761, 768, 820, 880, 881, 900,
  960, 961, 1000, 1024, 1051, 1180, 1181, 1280, 1320, 1440, 1920,
]
const routes = ['', 'cases', 'skills', 'skill/ld-skill', 'resources', 'case/1', 'search', 'forum']
const browser = await launch()
try {
  const touch = process.env.FOLIO_INPUT === 'touch'
  const p = await browser.newPage({
    locale: 'zh-CN',
    hasTouch: touch,
    reducedMotion: 'reduce',
    viewport: { width: 1280, height: 860 },
  })
  const press = (el) => (touch ? el.tap() : el.click())
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(12500)
  const go = async (path) => {
    await p.goto(base + '#/' + path, { waitUntil: 'domcontentloaded' })
    await p.locator(path ? 'main[data-page="' + path.split('/')[0] + '"] h1' : '.frontpage h1').waitFor()
    await p.evaluate(() => document.fonts.ready)
  }
  const size = async (width) => {
    await p.setViewportSize({ width, height: width < 600 ? 844 : 900 })
    await p.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
  }
  const faults = []
  for (const path of routes) {
    await go(path)
    for (const width of widths) {
      await size(width)
      const issues = await p.evaluate(() => {
        const out = []
        const rect = (el) => el.getBoundingClientRect()
        const visible = (el) => rect(el).width && rect(el).height
        if (document.documentElement.scrollWidth > innerWidth + 1)
          out.push('page ' + document.documentElement.scrollWidth + 'px')
        for (const selector of [
          '.site-head > *:not(dialog)',
          '.site-head > nav > a',
          '.hero-shortcuts a',
          '.rs-topics a',
          '.tabs button',
          '.shelf-columns > section',
          '.versions > article',
          '.resource-grid > article',
          '.search-start > a',
        ]) {
          const boxes = [...document.querySelectorAll(selector)].filter(visible).map(rect)
          for (const [i, a] of boxes.entries()) {
            if (a.x < -1 || a.right > innerWidth + 1) out.push(selector + ' clipped')
            if (
              boxes
                .slice(i + 1)
                .some(
                  (b) =>
                    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1 &&
                    Math.min(a.right, b.right) - Math.max(a.x, b.x) > 1,
                )
            )
              out.push(selector + ' overlap')
          }
        }
        if (document.querySelectorAll('main h1').length !== 1) out.push('heading')
        const hero = document.querySelector('.hero h1')
        if (hero) {
          const shortcuts = [...document.querySelectorAll('.hero-shortcuts a')].filter(visible)
          if (shortcuts.length !== 3 || shortcuts.some((a) => rect(a).height < 36)) out.push('shortcuts')
          if (innerWidth < 961 && !shortcuts.some((a) => a.hash === '#/forum')) out.push('forum link')
        }
        if (hero && rect(hero).height > parseFloat(getComputedStyle(hero).lineHeight) + 1)
          out.push('wrapped title')
        const nav = visible(document.querySelector('.site-head > nav'))
        if (nav === !!visible(document.querySelector('.burger'))) out.push('navigation')
        return out
      })
      if (issues.length) faults.push([path || 'home', width, issues.join(', ')])
    }
  }
  assert.deepEqual(faults, [])
  console.log(
    '✓ ' +
      routes.length +
      ' views × ' +
      widths.length +
      ' widths, navigation, readable page width and non-overlapping controls',
  )
  await size(390)
  await go('')
  const click = (selector) => press(p.locator(selector))
  await p.waitForFunction(() => document.querySelector('.scene canvas')?.width > 300)
  await size(390)
  // Only the decorative canvas should react. A reduced-motion preference freezes the drawing.
  const frame = () =>
    p.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
  const chart = () => p.locator('.scene canvas').evaluate((canvas) => canvas.toDataURL())
  const move = () =>
    p.locator('.stage').dispatchEvent('pointermove', { pointerType: 'mouse', clientX: 12, clientY: 120 })
  const still = await chart()
  await move()
  await frame()
  assert.equal((await chart()) === still, true, 'decorative canvas must remain static')
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await frame()
  await move()
  await frame()
  assert.equal((await chart()) !== still, true, 'scene reacts to mouse input')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await frame()
  assert.equal((await chart()) === still, true, 'scene returns to rest')
  console.log('✓ Interactive illustration and reduced-motion mode')
  await click('button.burger')
  await click('dialog .drawer a[href="#/cases"]')
  await p.locator('.case-index').waitFor()
  assert.equal(await p.locator('dialog[open]').count(), 0)
  await click('.case-index a[href="#/case/1"]')
  await p.locator('.annotation').waitFor()
  await click('.marker')
  await p.locator('.annotation').waitFor({ state: 'hidden' })
  await p.locator('.marker').press('Enter')
  await p.locator('.annotation').waitFor()
  await click('.crumb a[href="#/cases"]')
  await p.locator('.case-index').waitFor()
  await click('footer a[href="#/cases"]')
  await p.waitForFunction(() => window.scrollY === 0)
  console.log('✓ Mobile drawer → case → toggle annotation → case index → return to top')
  await go('skills')
  const button = (name) => press(p.locator('main').getByRole('button', { name, exact: true }))
  await button('文献综述')
  const field = p.locator('.catalogue-filters input')
  await field.fill('LD Skill')
  const filtered = p.url()
  const query = new URLSearchParams(new URL(filtered).hash.split('?')[1])
  assert.equal(query.get('q'), 'LD Skill')
  assert.equal(query.get('task'), '文献综述')
  await click('.project-line[href="#/skill/ld-skill"]')
  await button('配套模板')
  assert(p.url().endsWith('?view=templates'))
  await p.locator('.project-detail article a[href="#/resource/excel"]').first().waitFor()
  await p.reload({ waitUntil: 'domcontentloaded' })
  await p.locator('.project-detail .tabs [aria-pressed="true"]').filter({ hasText: '配套模板' }).waitFor()
  await p.goBack()
  await p.waitForURL(filtered)
  await field.waitFor()
  assert.equal(await field.inputValue(), 'LD Skill')
  assert.equal(await p.locator('.catalogue-filters [aria-pressed="true"]').textContent(), '文献综述')
  await size(1024)
  await click('.site-head nav a[href="#/skills"]')
  await p.waitForFunction(() => document.querySelector('.catalogue-filters input')?.value === '')
  await go('search')
  await p.locator('.search-start').waitFor()
  await button('员工建言')
  await p.locator('.result-group a[href="#/case/1"]').waitFor()
  await p.locator('.finder input').fill('')
  await p.locator('.search-start').waitFor()
  assert.equal(await p.locator('.result-group').count(), 0)
  assert.deepEqual(errors, [])
  console.log('✓ Skill filters, detail tabs, reloading, navigating back, clearing and grouped search')
} finally {
  await browser.close()
}
