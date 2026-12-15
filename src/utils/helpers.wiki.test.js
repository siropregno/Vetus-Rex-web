// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { wikiUrl, WIKI_URL } from './helpers'
import en from '../i18n/en.json'
import es from '../i18n/es.json'
import de from '../i18n/de.json'

describe('wikiUrl', () => {
  it('sends Spanish to the root and the other languages to /en/', () => {
    expect(wikiUrl('es')).toBe(`${WIKI_URL}/`)
    expect(wikiUrl('en')).toBe(`${WIKI_URL}/en/`)
    expect(wikiUrl('de')).toBe(`${WIKI_URL}/en/`)
  })

  it('has its menu label in every language', () => {
    for (const messages of [en, es, de]) {
      expect(messages.nav.wiki).toBe('Wiki')
    }
  })
})
