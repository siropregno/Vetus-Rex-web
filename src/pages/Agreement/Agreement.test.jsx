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

const SECTIONS = ['stored', 'purpose', 'shared', 'rules', 'actions', 'more']
const counts = (messages) => SECTIONS.map((key) => messages.agreement[key].items.length)

describe.each([['es', es], ['en', en], ['de', de]])('user agreement in %s', (lang, messages) => {
  let page
  beforeEach(async () => {
    await i18n.changeLanguage(lang)
    window.history.pushState({}, '', `/${lang}/agreement`)
    page = document.createElement('div')
    page.innerHTML = renderToStaticMarkup(<App />)
  })

  it('shows every section with all its lines', () => {
    const cards = [...page.querySelectorAll('.agreement-section')]
    expect(cards.map((card) => card.querySelector('h2').textContent)).toEqual(SECTIONS.map((key) => messages.agreement[key].title))
    expect(cards.map((card) => card.querySelectorAll('li').length)).toEqual(counts(messages))
  })

  it('says the same as in the other languages, line by line', () => {
    expect(counts(messages)).toEqual(counts(es))
  })

  it('names the studio, the date of the version and the days messages are kept', () => {
    const [year, , day] = AGREEMENT_VERSION.split('-')
    const subtitle = page.querySelector('.content-header-subtitle').textContent
    expect(subtitle).toContain('TikiTiki Studios')
    expect(subtitle).toContain(year)
    expect(subtitle).toContain(String(Number(day)))
    expect(page.textContent).toContain('90')
    expect(page.textContent).not.toContain('{{')
  })

  it('is linked in the footer', () => {
    expect(page.querySelector(`.footer-links a[href="/${lang}/agreement"]`).textContent).toBe(messages.agreement.title)
  })
})
