// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import i18n from '../../i18n/i18n'
import App from '../../App'
import { AGREEMENT_VERSION } from '../../lib/agreement'
import en from '../../i18n/en.json'
import es from '../../i18n/es.json'
import de from '../../i18n/de.json'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))

const counts = (messages) => messages.agreement.sections.map(({ clauses }) => clauses.length)

describe.each([['es', es], ['en', en], ['de', de]])('user agreement in %s', (lang, messages) => {
  let page
  beforeEach(async () => {
    await i18n.changeLanguage(lang)
    window.history.pushState({}, '', `/${lang}/terms`)
    page = document.createElement('div')
    page.innerHTML = renderToStaticMarkup(<App />)
  })

  it('numbers every section and clause, so they can be cited', () => {
    const { sections } = messages.agreement
    expect([...page.querySelectorAll('.agreement h2')].map((h) => h.textContent)).toEqual(sections.map(({ title }, i) => `${i + 1}. ${title}`))
    const numbers = [...page.querySelectorAll('.agreement-clause')].map((clause) => clause.firstChild.textContent)
    expect(numbers).toEqual(sections.flatMap(({ clauses }, i) => clauses.map((_, j) => `${i + 1}.${j + 1}`)))
  })

  it('has the same clauses as the other languages', () => {
    expect(counts(messages)).toEqual(counts(es))
  })

  it('reads as a plain document, without icons or cards', () => {
    expect(page.querySelectorAll('.agreement svg, .agreement img, .agreement ul, .forum-rule-card')).toHaveLength(0)
  })

  it('names the studio, the date of the version and the days messages are kept', () => {
    const [year, , day] = AGREEMENT_VERSION.split('-')
    const date = page.querySelector('.agreement-date').textContent
    expect(date).toContain(year)
    expect(date).toContain(String(Number(day)))
    const text = page.querySelector('.agreement').textContent
    expect(text).toContain('TikiTiki Studios')
    expect(text).toContain('90')
    expect(text).not.toContain('{{')
    expect(text).not.toMatch(/acuerdo\b|agreement|vereinbarung/i)
  })

  it('is linked in the footer', () => {
    expect(page.querySelector(`.footer-links a[href="/${lang}/terms"]`).textContent).toBe(messages.agreement.title)
  })
})
