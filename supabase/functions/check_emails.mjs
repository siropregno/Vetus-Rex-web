// Dibuja los emails en Edge como los muestran distintos programas de correo, en la compu y en el celular, y
// revisa que nada se salga, que se lean y que el botón esté entero. No manda nada ni sale a internet.
//   npm run eval:emails
//   npm run eval:emails -- --shots carpeta   (además guarda las capturas)
//   npm run eval:emails -- --live            (en cambio, revisa producción: que lo que cargan esté publicado y que
//                                             las funciones no le hagan caso a cualquiera; no manda nada)
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { GAME } from './_shared/game_ui.ts'
import { buildEmailHtml as news } from './send-news-notification/email.ts'
import { buildEmailHtml as ticket } from './send-ticket-notification/email.ts'
import { resetPassword } from '../templates/build.mjs'

const args = process.argv.slice(2)
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null
if (shots) mkdirSync(shots, { recursive: true })

const COVER = 'https://cover.invalid/a.png'
const article = { id: '1', title: 'La vigilia del cuervo: evento de invierno', tag: 'announcement', content: '<p>Los faroles de Umbra vuelven a encenderse. Durante dos semanas, las criaturas del bosque sueltan plumas de cuervo que se cambian en la plaza por recompensas.</p>' }
/** El email de la contraseña como sale en un idioma: Supabase completa lo que va entre {{ }}. */
const inLang = (html, lang) => html.replace(/^.*?(?=<!DOCTYPE)/s, '')
  .replace(/\{\{ if eq \$lang "es" \}\}(.*?)\{\{ else if eq \$lang "de" \}\}(.*?)\{\{ else \}\}(.*?)\{\{ end \}\}/g, (_, es, de, en) => ({ es, de, en })[lang])
const emails = {
  noticia: news({ ...article, cover_image_url: COVER }, 'es'),
  'noticia sin imagen': news({ ...article, cover_image_url: null }, 'de'),
  ticket: ticket({ id: '1', subject: 'No puedo entrar a mi cuenta', tag: 'account_issue', priority: 'high', username: 'aria', content: '<p>Desde ayer dice que la contraseña está mal y no me llega el email para cambiarla.</p>' }),
  ...Object.fromEntries(['es', 'en', 'de'].map((lang) => [`contraseña ${lang}`, inLang(resetPassword(), lang)])),
}

if (args.includes('--live')) {
  const urls = new Set(Object.values(emails).flatMap((html) => [...html.matchAll(/https:\/\/vetusrex\.online\/[\w./-]+\.(?:png|jpg|woff2)/g)].map((m) => m[0])))
  const results = await Promise.all([...urls].map(async (url) => {
    const response = await fetch(url)
    const type = response.headers.get('content-type') ?? ''
    const kb = Math.round((await response.arrayBuffer()).byteLength / 1024)
    // las fuentes se cargan desde el programa de correo: necesitan permiso para otros sitios
    const ok = response.ok && kb < 1024 && (url.endsWith('.woff2') ? response.headers.get('access-control-allow-origin') === '*' : type.startsWith('image/'))
    return { ok, line: `${url} (HTTP ${response.status}, ${type}, ${kb} KB)` }
  }))
  // Con un pedido vacío: aunque una función esté abierta, contesta "Invalid payload" y no manda nada.
  const env = process.env.VITE_SUPABASE_URL ? process.env
    : Object.fromEntries([...readFileSync(join(import.meta.dirname, '../../.env.local'), 'utf8').matchAll(/^(\w+)=["']?([^"'\r\n]*)/gm)].map((m) => [m[1], m[2].trim()]))
  for (const name of ['send-news-notification', 'send-ticket-notification']) {
    for (const [who, headers] of [['sin clave', {}], ['con la clave pública', { authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}` }]]) {
      const { status } = await fetch(`${env.VITE_SUPABASE_URL}/functions/v1/${name}`, { method: 'POST', headers, body: '{}' })
      results.push({ ok: status === 401, line: `${name}, ${who}: HTTP ${status}${status === 401 ? '' : ', la puede llamar cualquiera'}` })
    }
  }
  for (const { ok, line } of results) console.log(`${ok ? 'ok    ' : 'FALLA '} ${line}`)
  process.exit(results.every(({ ok }) => ok) ? 0 : 1)
}

const noFonts = (html) => html.replace(/<style>[\s\S]*?<\/style>/, '')
const APPS = {
  'Apple Mail': { edit: (html) => html },
  // Gmail saca las fuentes, las sombras del texto y el fondo del body
  Gmail: { edit: (html) => noFonts(html).replace(/text-shadow:[^;"]*;?/g, '').replace(/<body[^>]*>/, '<body style="margin: 0">') },
  // Outlook de Windows no dibuja imágenes de fondo, degradés ni esquinas redondas
  Outlook: { edit: (html) => noFonts(html).replace(/ background="[^"]*"/g, '').replace(/background: ?([^;"]*)/g, (_, v) => (v.startsWith('#') ? `background: ${v.split(' ')[0]}` : '')).replace(/border-radius:[^;"]*/g, '') },
  'sin imágenes': { edit: (html) => html, blocked: true },
}
const root = join(import.meta.dirname, '../../public')
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined })

async function check(context, app, name, width) {
  const { edit, blocked } = APPS[app]
  const page = await context.newPage()
  const problems = []
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    const path = url.href === COVER ? join(root, 'logo.png') : join(root, url.pathname)
    if (blocked) return route.abort()
    if (!existsSync(path)) problems.push(`falta ${url.pathname}`)
    return existsSync(path) ? route.fulfill({ path, headers: { 'access-control-allow-origin': '*' } }) : route.abort()
  })
  await page.setContent(edit(emails[name]), { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  problems.push(...await page.evaluate(({ height, cap, blocked }) => {
    const out = []
    const over = document.documentElement.scrollWidth - innerWidth
    if (over > 0) out.push(`se sale ${over}px`)
    const link = [...document.querySelectorAll('a')].find((a) => a.closest('td')?.getAttribute('height') === String(height))
    const cell = link.closest('td'), table = cell.closest('table').getBoundingClientRect()
    if (Math.abs(table.height - height) > 0.5) out.push(`el botón mide ${table.height}px`)
    if (!blocked && Math.abs(table.width - cell.getBoundingClientRect().width - 2 * cap) > 0.5) out.push('el botón no tiene las dos puntas')
    if (link.scrollWidth > innerWidth - 60) out.push('el texto del botón no entra')
    // El texto contra el color liso que tiene detrás: con las texturas es igual o más oscuro
    const rgb = (color) => (color.match(/[\d.]+/g) ?? []).map(Number)
    const light = (c) => c.slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent.trim()
      if (!text) continue
      let back = walker.currentNode.parentElement
      const color = rgb(getComputedStyle(back).color)
      while (back && (rgb(getComputedStyle(back).backgroundColor)[3] ?? 1) < 1) back = back.parentElement
      if (!back) { out.push(`"${text}" sin fondo`); continue }
      const [a, b] = [light(color), light(rgb(getComputedStyle(back).backgroundColor))].sort((x, y) => y - x)
      const contrast = (a + 0.05) / (b + 0.05)
      if (contrast < 3.5) out.push(`"${text.slice(0, 30)}" se lee mal (${contrast.toFixed(1)}:1)`)
    }
    return out
  }, { height: GAME.button.height, cap: GAME.button.cap, blocked: !!blocked }))
  if (shots) await page.screenshot({ path: join(shots, `${app}_${name}_${width}.png`.replace(/\s+/g, '-')), fullPage: true })
  await page.close()
  return { label: `${app} ${width} ${name}`, problems }
}

const results = (await Promise.all([680, 360].map(async (width) => {
  const context = await browser.newContext({ viewport: { width, height: 800 } })
  return Promise.all(Object.keys(APPS).flatMap((app) => Object.keys(emails).map((name) => check(context, app, name, width))))
}))).flat()
await browser.close()
const bad = results.filter(({ problems }) => problems.length)
for (const { label, problems } of bad) console.log(`FALLA  ${label}: ${problems.join('; ')}`)
console.log(`${results.length - bad.length}/${results.length} bien`)
process.exitCode = bad.length ? 1 : 0
