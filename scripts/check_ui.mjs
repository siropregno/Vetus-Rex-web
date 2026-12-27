// Abre todas las páginas de la web en Edge, en la compu y en el celular, con datos de mentira y sin salir a
// internet. Revisa que nada se salga de la pantalla, que no haya errores, que los botones midan lo mismo y
// que las ventanas se despeguen del fondo y se dibujen sin costuras.
//   npm run eval:ui                       (todas)
//   npm run eval:ui -- forum ranking      (las que contengan esas palabras)
//   npm run eval:ui -- --shots carpeta    (además guarda las capturas)
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { answer, session } from './ui_fixtures.mjs'

const args = process.argv.slice(2)
const shots = args.includes('--shots') ? args.splice(args.indexOf('--shots'), 2)[1] : null
if (shots) mkdirSync(shots, { recursive: true })

const PUBLIC = ['', 'news', 'news/n2', 'ranking', 'gallery', 'downloads', 'patch-notes', 'forum', 'forum/rules', 'forum/category/general', 'forum/p1', 'login', 'register', 'reset-password', 'terms', 'no-existe']
const PRIVATE = ['', 'profile', 'profile?tab=chars', 'profile?tab=friends', 'profile?tab=options', 'change-password', 'news/create', 'news/edit/n1', 'forum/p1', 'forum/create', 'support', 'support/create', 'support/t1', 'companion', 'admin', 'admin/users', 'admin/users/u1', 'admin/log', 'admin/support', 'admin/support/t1']
const SEAM = 12 // salto de brillo entre píxeles vecinos (suma de R, G y B); con la unión a la vista daba 52
const WIDTHS = [1440, 390]
const BUTTON = 36 // --g-btn-height
const CONTRAST = 4.5 // WCAG AA para texto normal
const DEPTH = 3 // cuántas veces más clara que el fondo tiene que ser una ventana (con el fondo de cuero daba 2)

// La web de prueba apunta a un Supabase que no existe: un pedido que se escape no llega a ningún lado.
process.env.VITE_SUPABASE_URL = 'https://ui.supabase.invalid'
process.env.VITE_SUPABASE_ANON_KEY = 'x'
const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, cacheDir: 'node_modules/.vite-ui', logLevel: 'error', clearScreen: false })
await server.listen()
const base = `http://127.0.0.1:${server.httpServer.address().port}`
const browser = await chromium.launch({ channel: 'msedge' })

const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b

async function check(context, path, width, logged) {
  const page = await context.newPage()
  const problems = []
  page.on('pageerror', (e) => problems.push(`error: ${e.message}`))
  await page.goto(`${base}/es/${path}`, { waitUntil: 'load' })
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
  await page.waitForTimeout(400)
  const found = await page.evaluate((height) => {
    const visible = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true })
    const name = (el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`
    // Un control que quedó con la cara del navegador: el mismo fondo que uno sin estilos
    const plain = ['button', 'textarea', 'input', 'select'].map((tag) => {
      const el = document.createElement(tag); el.style.all = 'revert'; document.body.append(el)
      const color = getComputedStyle(el).backgroundColor; el.remove(); return color
    })
    const bare = [...document.querySelectorAll('button, textarea, select, input')].filter(visible)
      .filter((el) => el.type !== 'file' && plain.includes(getComputedStyle(el).backgroundColor) && getComputedStyle(el).appearance !== 'none')
    const buttons = [...document.querySelectorAll('.button-a, .button-b, .button-danger')].filter(visible)
    return {
      over: document.documentElement.scrollWidth - innerWidth,
      buttons: [...new Set(buttons.filter((b) => Math.abs(b.offsetHeight - height) > 0.5).map((b) => `${name(b)} mide ${b.offsetHeight}`))],
      bare: [...new Set(bare.map((el) => `${name(el)} sin estilo`))],
      empty: document.getElementById('root').innerText.trim().length < 10,
    }
  }, BUTTON)
  if (found.over > 0) problems.push(`se sale ${found.over}px`)
  if (found.empty) problems.push('la página está vacía')
  problems.push(...found.buttons, ...found.bare)
  if (path === 'ranking' && width === 1440) {
    // El centro de la ventana contra el borde de la pantalla, promediados
    const box = await page.locator('.ranking-table, .ranking-list').first().boundingBox()
    const mean = async (clip) => {
      const png = (await page.screenshot({ clip })).toString('base64')
      return page.evaluate(async (data) => {
        const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode()
        const c = new OffscreenCanvas(1, 1).getContext('2d'); c.drawImage(image, 0, 0, 1, 1)
        return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3)
      }, png)
    }
    const y = Math.round(box.y + 90)
    const window = await mean({ x: box.x + box.width / 2, y, width: 120, height: 40 }), back = await mean({ x: 20, y, width: 120, height: 40 })
    const times = luminance(window) / Math.max(1, luminance(back))
    if (times < DEPTH) problems.push(`la ventana ${window} casi no se despega del fondo ${back} (${times.toFixed(1)}x)`)
  }
  if (path === '') problems.push(...await page.evaluate(() => {
    // La portada: la imagen de lado a lado y la ventana metida abajo, sin tapar los botones
    const box = (s) => document.querySelector(s).getBoundingClientRect()
    const banner = box('.home-banner'), panel = box('.separator'), actions = box('.home-banner-actions'), bar = box('.navbar'), out = []
    if (banner.left > 0 || banner.right < document.documentElement.clientWidth) out.push('la imagen de la portada no llega a los bordes')
    if (Math.abs(banner.top - bar.bottom) > 1) out.push(`entre la barra y la imagen quedan ${banner.top - bar.bottom}px`)
    if (banner.bottom - panel.top < 40) out.push('la ventana no se mete sobre la imagen')
    if (panel.top - actions.bottom < 16) out.push('la ventana tapa los botones de la portada')
    return out
  }))
  if (path === '') {
    // El texto de la portada contra el punto más claro de la imagen que tiene detrás
    const text = page.locator('.home-banner-text'), clip = await text.boundingBox()
    const color = await text.evaluate((el) => getComputedStyle(el).color.match(/[\d.]+/g).slice(0, 3).map(Number))
    await page.addStyleTag({ content: '.home-banner-content { visibility: hidden }' }).then((tag) => tag.evaluate((el) => { el.id = 'sin-texto' }))
    const png = (await page.screenshot({ clip })).toString('base64')
    await page.evaluate(() => document.getElementById('sin-texto').remove())
    const contrast = await page.evaluate(async ([data, ink]) => {
      const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode()
      const c = new OffscreenCanvas(image.width, image.height).getContext('2d'); c.drawImage(image, 0, 0)
      const px = c.getImageData(0, 0, image.width, image.height).data
      const light = (rgb) => rgb.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
      let back = 0
      for (let i = 0; i < px.length; i += 4) back = Math.max(back, light([px[i], px[i + 1], px[i + 2]]))
      return (light(ink) + 0.05) / (back + 0.05)
    }, [png, color])
    if (contrast < CONTRAST) problems.push(`el texto de la portada no se lee sobre la imagen (${contrast.toFixed(1)}:1)`)
  }
  if (path === '' && width === 1440) {
    await page.setViewportSize({ width: 1920, height: 900 })
    const gap = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.home-news-grid .news-card')].map((c) => c.getBoundingClientRect())
      const row = cards.filter((c) => c.top === cards[0].top)
      return row.length < 3 ? NaN : document.querySelector('.home-news').getBoundingClientRect().right - row.at(-1).right
    })
    if (!(Math.abs(gap) <= 1)) problems.push(`en 1920 a la fila de noticias le sobran ${gap}px`)
    await page.setViewportSize({ width, height: 900 })
  }
  const label = `${logged ? 'con' : 'sin'} sesión ${width} /${path}`
  if (shots) await page.screenshot({ path: join(shots, `${logged ? 'in' : 'out'}_${path.replace(/[^\w]+/g, '_') || 'home'}_${width}.png`), fullPage: true, animations: 'disabled' })
  await page.close()
  return { label, problems }
}

/** Ventanas de medidas con decimales: entre las piezas de la sombra no se tiene que ver ninguna línea. */
async function seams() {
  const page = await browser.newPage({ viewport: { width: 1300, height: 760 } })
  const boxes = Array.from({ length: 8 }, (_, i) => [10 + i * 160.3, 5 + i * 0.17, 150 + i * 0.125, 380 + i * 0.125]).concat(Array.from({ length: 8 }, (_, i) => [10 + i * 160, 450 + i * 0.3, 150 + i * 0.21, 150 + i * 0.4]))
  const css = readFileSync(new URL('../src/styles/game-ui.css', import.meta.url), 'utf8').replace(/url\("\/game-ui\/leather\.webp"\)[^#;]*/g, '')
  await page.setContent(`<style>${css} body{margin:0;background:#000} div{position:absolute;background:var(--g-window-bg)}</style>${boxes.map(([x, y, w, h]) => `<div style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></div>`).join('')}`)
  await page.waitForTimeout(300)
  const png = (await page.screenshot()).toString('base64')
  const worst = await page.evaluate(async ([data, list]) => {
    const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode()
    const c = new OffscreenCanvas(image.width, image.height).getContext('2d'); c.drawImage(image, 0, 0)
    const px = c.getImageData(0, 0, image.width, image.height).data
    const at = (x, y) => { const i = (y * image.width + x) * 4; return px[i] + px[i + 1] + px[i + 2] }
    return Math.max(...list.map(([l, t, w, h]) => {
      let max = 0
      // adentro de los 8 px del borde no: ahí la brasa empieza de golpe, como en el juego
      for (let y = Math.round(t) + 8; y < t + h - 8; y++) for (const x of [Math.round(l) + 10, Math.round(l + w) - 10]) max = Math.max(max, Math.abs(2 * at(x, y) - at(x, y - 1) - at(x, y + 1)))
      for (let x = Math.round(l) + 8; x < l + w - 8; x++) for (const y of [Math.round(t) + 10, Math.round(t + h) - 10]) max = Math.max(max, Math.abs(2 * at(x, y) - at(x - 1, y) - at(x + 1, y)))
      return max
    }))
  }, [png, boxes])
  await page.close()
  return { label: 'ventanas con decimales', problems: worst > SEAM ? [`se ve la unión de la sombra (${worst})`] : [] }
}

const jobs = []
for (const logged of [false, true]) for (const width of WIDTHS) {
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 }, locale: 'es-AR' })
  await context.route((url) => url.host !== new URL(base).host, (route) => (
    route.request().url().startsWith(process.env.VITE_SUPABASE_URL) ? route.fulfill(answer(route.request().url(), route.request().headers())) : route.abort()
  ))
  await context.routeWebSocket(/supabase\.invalid/, () => {})
  if (logged) await context.addInitScript((s) => localStorage.setItem('sb-ui-auth-token', JSON.stringify(s)), session)
  for (const path of logged ? PRIVATE : PUBLIC) if (!args.length || args.some((a) => path.includes(a))) jobs.push(() => check(context, path, width, logged))
}
// La primera sola: así Vite prepara las dependencias una vez
const results = [await seams(), await jobs.shift()()]
await Promise.all(Array.from({ length: 10 }, async () => { while (jobs.length) results.push(await jobs.shift()()) }))
await browser.close()
await server.close()

const bad = results.filter((r) => r.problems.length)
for (const { label, problems } of bad) console.log(`FALLA  ${label}: ${problems.join('; ')}`)
console.log(`${results.length - bad.length}/${results.length} bien`)
process.exit(bad.length ? 1 : 0)
