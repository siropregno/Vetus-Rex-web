// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { excerpt } from './_shared/email.ts'
import { buildEmailHtml as newsEmail, TAG_COLORS, TEXTS } from './send-news-notification/email.ts'
import { buildEmailHtml as ticketEmail } from './send-ticket-notification/email.ts'
import { resetPassword } from '../templates/build.mjs'
import saved from '../templates/reset-password.html?raw'
import { NEWS_TAGS } from '../../src/utils/helpers'
import es from '../../src/i18n/es.json'
import en from '../../src/i18n/en.json'
import de from '../../src/i18n/de.json'

const ARTICLE = { id: 'a/1', title: 'Duelos & <b>oro</b>', tag: 'update', content: '<p>Hola.</p><p>Chau &amp; suerte</p>', cover_image_url: null }
const TICKET = { id: 't1', subject: 'No <i>entro</i>', tag: 'account_issue', priority: 'high', username: 'aria', content: '<p>Ayuda</p>' }
const emails = {
  'news en español': newsEmail(ARTICLE, 'es'), 'news in English': newsEmail(ARTICLE, 'en'), 'news auf Deutsch': newsEmail(ARTICLE, 'de'),
  ticket: ticketEmail(TICKET), 'reset password': resetPassword(),
}

describe('every email', () => {
  it.each(Object.entries(emails))('%s: has the logo, one button and what email apps need', (_, html) => {
    expect(html).toContain('src="https://vetusrex.online/logo.png"')
    expect(html.match(/border-radius: 999px; background-color/g)).toHaveLength(1)
    expect(html).not.toMatch(/undefined|null|var\(--|<script|<link|class=/)
    // Gmail corta los emails de más de 102 KB.
    expect(html.length).toBeLessThan(50_000)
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
