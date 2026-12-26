// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { GAME } from './_shared/game_ui.ts'
import { excerpt } from './_shared/email.ts'
import { buildEmailHtml as newsEmail, TAG_COLORS, TEXTS } from './send-news-notification/email.ts'
import { buildEmailHtml as ticketEmail, PRIORITIES } from './send-ticket-notification/email.ts'
import { resetPassword } from '../templates/build.mjs'
import saved from '../templates/reset-password.html?raw'
import { NEWS_TAGS, TICKET_PRIORITIES } from '../../src/utils/helpers'
import es from '../../src/i18n/es.json'
import en from '../../src/i18n/en.json'
import de from '../../src/i18n/de.json'

const ARTICLE = { id: 'a/1', title: 'Duelos & <b>oro</b>', tag: 'update', content: '<p>Hola.</p><p>Chau &amp; suerte</p>', cover_image_url: null }
const TICKET = { id: 't1', subject: 'No <i>entro</i>', tag: 'account_issue', priority: 'high', username: 'aria', content: '<p>Ayuda</p>' }
const emails = {
  'news en español': newsEmail(ARTICLE, 'es'), 'news in English': newsEmail(ARTICLE, 'en'), 'news auf Deutsch': newsEmail(ARTICLE, 'de'),
  ticket: ticketEmail(TICKET), 'reset password': resetPassword(),
}
const file = (path) => join(import.meta.dirname, '../..', path)
const css = readFileSync(file('src/styles/game-ui.css'), 'utf8') + readFileSync(file('src/index.css'), 'utf8')

describe('every email', () => {
  it.each(Object.entries(emails))('%s: has the logo, one button and what email apps need', (_, html) => {
    expect(html).toContain('src="https://vetusrex.online/logo.png"')
    expect(html.match(/email-button-middle\.png'/g)).toHaveLength(1)
    expect(html).not.toMatch(/undefined|null|NaN|var\(--|<script|<link|class=/)
    // Gmail corta los emails de más de 102 KB.
    expect(html.length).toBeLessThan(50_000)
  })

  it.each(Object.entries(emails))('%s: every file it loads is published with the site', (_, html) => {
    const urls = [...html.matchAll(/https:\/\/vetusrex\.online(\/[\w./-]+\.(?:png|jpg|webp|woff2))/g)].map((m) => m[1])
    expect(new Set(urls).size).toBeGreaterThan(4)
    expect([...new Set(urls)].filter((url) => !existsSync(file(`public${url}`)))).toEqual([])
  })

  // Con las imágenes bloqueadas, y en Outlook siempre, queda el color liso de atrás.
  it.each(Object.entries(emails))('%s: has a plain color behind every texture', (_, html) => {
    const cells = html.match(/<t[^>]* background="[^>]*>/g)
    for (const cell of cells) expect(cell).toMatch(/bgcolor="#[0-9a-f]{6}"/)
  })
})

describe('the look of the game', () => {
  it('is the same as on the site (if not: npm run game-ui)', () => {
    const token = (name) => css.match(new RegExp(`${name}: ([^;]+);`))[1].replaceAll('"', "'")
    expect(GAME.page).toBe(token('--page'))
    for (const [name, value] of Object.entries(GAME.color)) expect(value).toBe(token(`--g-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`))
    expect([GAME.font, GAME.fontTitle, `${GAME.button.height}px`, GAME.button.text]).toEqual(['--g-font', '--g-font-title', '--g-btn-height', '--g-btn-color'].map(token))
  })

  it('has no color written by hand', () => {
    for (const path of ['_shared/email.ts', 'send-ticket-notification/email.ts', '../templates/build.mjs']) {
      expect(readFileSync(join(import.meta.dirname, path), 'utf8').match(/#[0-9a-f]{3,8}\b|rgba?\(/gi), path).toBeNull()
    }
  })

  it('frames tickets and passwords like a window of the game', () => {
    for (const html of [emails.ticket, emails['reset password']]) {
      expect(html).toContain('email-leather.jpg')
      for (const corner of ['tl', 'tr', 'bl', 'br']) expect(html).toContain(`email-corner-${corner}.png`)
    }
  })
})

describe('news email', () => {
  it.each([['es', es], ['en', en], ['de', de]])('is all in the language of the player: %s', (lang, site) => {
    const html = newsEmail(ARTICLE, lang)
    expect(html).toContain(`<html lang="${lang}">`)
    for (const text of [TEXTS[lang].tags.update, TEXTS[lang].read, TEXTS[lang].stop]) expect(html).toContain(text)
    expect(html).toContain(`href="https://vetusrex.online/${lang}/news/a%2F1"`)
    expect(html).toContain(`href="https://vetusrex.online/${lang}/profile?tab=options"`)
    expect(TEXTS[lang].tags).toEqual(site.tags)
  })

  it('uses the tag colors of the site', () => {
    expect(TAG_COLORS).toEqual(Object.fromEntries(Object.entries(NEWS_TAGS).map(([tag, { color }]) => [tag, color])))
  })

  // Lo que pidió Siro para la tarjeta de la web: sin cuero, y la imagen pegada a los bordes.
  it('is the news card of the site: thin border, no leather, the image up to the border', () => {
    const html = newsEmail({ ...ARTICLE, cover_image_url: 'https://x.test/a.png' }, 'es')
    expect(html).not.toMatch(/email-(leather|corner|shade)/)
    expect(html).toContain(`border: 1px solid ${GAME.thinLine}`)
    expect(html).toMatch(/<td style="padding: 0 0 24px;[^>]*><img src="https:\/\/x\.test\/a\.png"[^>]*width: 100%/)
  })

  it('shows the article as text, never as code', () => {
    const html = newsEmail(ARTICLE, 'es')
    expect(html).toContain('Duelos &amp; &lt;b&gt;oro&lt;/b&gt;')
    expect(html).toContain('Hola. Chau &amp; suerte<')
    expect(newsEmail({ ...ARTICLE, cover_image_url: 'https://x.test/a.png" onerror="x' }, 'es')).toContain('src="https://x.test/a.png&quot; onerror=&quot;x"')
  })

  it('still goes out with a tag it does not know', () => {
    expect(newsEmail({ ...ARTICLE, tag: 'torneo' }, 'es')).toContain('>torneo<')
  })
})

describe('ticket email', () => {
  it('shows the ticket as text and links to it', () => {
    const html = ticketEmail(TICKET)
    for (const text of ['No &lt;i&gt;entro&lt;/i&gt;', 'aria', 'Account Issue', 'High', 'Ayuda', 'href="https://vetusrex.online/en/admin/support/t1"']) expect(html).toContain(text)
  })

  it('uses the priority colors of the site', () => {
    const colors = (list) => Object.fromEntries(Object.entries(list).map(([name, { color }]) => [name, color]))
    expect(colors(PRIORITIES)).toEqual(colors(TICKET_PRIORITIES))
  })

  it('leaves out the message box when the message is not saved yet', () => {
    expect(emails.ticket.split('padding: 14px 16px')).toHaveLength(2)
    expect(ticketEmail({ ...TICKET, content: '' })).not.toContain('padding: 14px 16px')
  })
})

describe('reset password email', () => {
  it('is up to date (if not: node supabase/templates/build.mjs)', () => {
    expect(saved.replace(/\r\n/g, '\n')).toBe(resetPassword())
  })
})

describe('excerpt', () => {
  it.each([
    ['<p>Uno</p><p>dos</p>', 'Uno dos'],
    ['<b>a</b>, b', 'a, b'],
    ['a &lt;b&gt; &amp;amp;', 'a <b> &amp;'],
    ['x'.repeat(30), `${'x'.repeat(20)}...`],
  ])('%s', (html, text) => expect(excerpt(html, 20)).toBe(text))
})
