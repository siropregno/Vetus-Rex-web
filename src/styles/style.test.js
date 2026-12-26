// La cara de la web es la interfaz del juego (styles/game-ui.css, que escribe scripts/game_ui.py). Acá se
// cuida que el CSS use sus tokens y no colores o fuentes sueltos, y lo que se decidió sobre el aspecto.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '../..')
const read = (file) => readFileSync(resolve(root, file), 'utf-8')
const clean = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')
const walk = (dir) => readdirSync(resolve(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))

const files = walk('src')
const game = clean(read('src/styles/game-ui.css'))
const sheets = files.filter((f) => f.endsWith('.css') && !f.endsWith('game-ui.css')).map((f) => ({ name: relative('src', f).replaceAll('\\', '/'), css: clean(read(f)) }))
const code = files.filter((f) => /\.jsx?$/.test(f) && !f.includes('.test.')).map(read).join('\n')
const all = sheets.map((s) => s.css).join('\n')
const sheet = (name) => sheets.find((s) => s.name === name).css

/** Lo que declara la primera regla con este selector. */
const rule = (name, selector) => {
  const found = [...sheet(name).matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => m[1].split(',').some((s) => s.trim() === selector))
  expect(found, `no hay regla ${selector} en ${name}`).toBeTruthy()
  return found[2]
}
const token = (name) => (game + sheet('index.css')).match(new RegExp(`${name}: (#[0-9a-f]{6})`))[1]
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const luminance = (color) => color.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
const LEATHER = [36, 21, 12] // el promedio de public/game-ui/leather.webp

describe('la interfaz del juego', () => {
  it('todas las variables que se usan están definidas', () => {
    const defined = new Set([...`${game}${all}${code}`.matchAll(/(--[\w-]+)["']?\s*:/g)].map((m) => m[1]))
    const used = [...`${game}${all}${code}`.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1])
    expect([...new Set(used)].filter((v) => !defined.has(v))).toEqual([])
  })

  it('las texturas y las fuentes que nombra existen', () => {
    const urls = [...game.matchAll(/url\("(\/game-ui\/[^"]+)"\)/g)].map((m) => m[1])
    expect(urls.length).toBeGreaterThan(5)
    expect(urls.filter((u) => !existsSync(join(root, 'public', u)))).toEqual([])
  })

  it('las ventanas se dibujan en píxeles enteros: con decimales se veía la unión de la sombra', () => {
    const whole = game.slice(game.indexOf('@supports (width: round(down, 1.5px, 1px))'))
    for (const name of ['--g-window-bg', '--g-window-low-bg']) expect(whole).toMatch(new RegExp(`${name}: [^;]*round\\(down, 100%, 1px\\)`))
  })

  it('los colores salen del juego: fuera de :root no hay ninguno escrito a mano', () => {
    for (const { name, css } of sheets) {
      // quedan afuera las variables propias (--x: #...) y el negro de las máscaras
      const rules = css.replace(/--[\w-]+:[^;]*;/g, '').replace(/mask(-image)?:[^;]*;/g, '')
      expect(rules.match(/#[0-9a-f]{3,8}\b|rgba?\((?!var)[^)]*\)|hsla?\(/gi), name).toBeNull()
    }
  })

  it('no vuelven las fuentes ni la piedra tallada de antes', () => {
    expect(all + code + read('index.html')).not.toMatch(/Candara|adorn-serif|typekit|--chipped|--carved|--gold-ring/i)
  })

  it('ninguna clase del CSS quedó sin usar', () => {
    const dynamic = /^(cmp-rt?\d|ProseMirror.*|is-editor-empty)$/ // se arman con un número o las pone el editor
    for (const { name, css } of sheets) {
      const classes = new Set([...css.matchAll(/([^{}]+)\{/g)].flatMap((m) => [...m[1].matchAll(/\.([a-zA-Z][\w-]*)/g)].map((c) => c[1])))
      const parts = (c) => new RegExp(`${c.replace(/-[^-]+$/, '')}-\\$\\{`)
      expect([...classes].filter((c) => !code.includes(c) && !dynamic.test(c) && !parts(c).test(code)), name).toEqual([])
    }
  })

  it('las etiquetas de noticias, foro y soporte usan colores de la paleta del juego', () => {
    const palette = new Set([...game.matchAll(/--g-[\w-]+: (#[0-9a-f]{6});/g)].map((m) => m[1]))
    const colors = read('src/utils/helpers.js').match(/#[0-9a-f]{6}/gi)
    expect(colors.length).toBeGreaterThan(10)
    expect([...new Set(colors)].filter((c) => !palette.has(c.toLowerCase()))).toEqual([])
  })

  it('el texto se lee sobre el cuero y sobre el fondo', () => {
    for (const name of ['--g-text', '--g-text-soft', '--g-muted', '--g-gold', '--g-gold-bright']) {
      for (const back of [LEATHER, rgb(token('--page')), rgb(token('--g-panel'))]) expect(contrast(rgb(token(name)), back), name).toBeGreaterThan(4.5)
    }
  })
})

describe('lo que se decidió sobre el aspecto', () => {
  it('el fondo es bastante más oscuro que las ventanas, y sin la textura de cuero', () => {
    expect(luminance(LEATHER) / luminance(rgb(token('--page')))).toBeGreaterThan(5)
    for (const s of ['html', 'body', 'body::before']) expect(rule('index.css', s), s).not.toContain('--g-leather')
    // el de index.html es el de antes de cargar el CSS: en una etiqueta <style>, para que --page le gane
    expect(read('index.html')).toContain(`<style>html{background-color:${token('--page')}}</style>`)
    expect(read('index.html')).not.toMatch(/<(html|body)[^>]*background/)
  })

  it('los enlaces de la barra van sin líneas entre ellos', () => {
    expect(rule('Components/Navbar/Navbar.css', '.nav-link')).not.toContain('border')
  })

  it('las tarjetas de noticias llevan el borde de la galería, sin cuero, y la imagen llega hasta el borde', () => {
    const card = rule('Components/NewsCard/NewsCard.css', '.news-card'), shot = rule('pages/Gallery/Gallery.css', '.gallery-item')
    for (const line of ['border: var(--g-thin-border)', 'border-image: var(--g-chat-frame)', 'background: var(--g-thin-solid)']) {
      expect(card).toContain(line)
      expect(shot).toContain(line)
    }
    expect(card + rule('Components/NewsCard/NewsCard.css', '.news-card-link')).not.toContain('padding')
    expect(rule('Components/NewsCard/NewsCard.css', '.news-card-image')).not.toMatch(/border|margin/)
  })

  it('la portada: la imagen va sin marco, de borde a borde, y la ventana de cuero se le mete encima', () => {
    const banner = rule('pages/Home/Home.css', '.home-banner')
    expect(banner).not.toMatch(/border|box-shadow|max-width/)
    expect(rule('pages/Home/Home.css', '.home-container')).toContain('margin: calc(-1 * var(--overlap)) auto 0')
    expect(rule('pages/Home/Home.css', '.home-banner-inner')).toContain('var(--overlap)') // para no tapar los botones
    expect(rule('Components/Separator/Separator.css', '.separator')).toContain('border-image: var(--g-window-frame)')
  })

  it('la portada: las noticias llenan la fila también en pantallas anchas, sin un lugar vacío', () => {
    expect(rule('pages/Home/Home.css', '.home-news-grid')).toContain('repeat(auto-fit,')
  })

  it('el texto de una noticia va sin fondo ni marco', () => {
    expect(rule('pages/News/NewsDetail.css', '.news-detail-content')).not.toMatch(/background|border-image/)
  })

  it('los botones miden todos lo mismo', () => {
    expect(all).not.toMatch(/--g-btn-height\s*:/)
    expect(all.match(/height: var\(--g-btn-height\)/g)).toHaveLength(1)
  })
})
