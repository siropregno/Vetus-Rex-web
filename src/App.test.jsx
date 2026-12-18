// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import i18n from './i18n/i18n'
import App from './App'
import en from './i18n/en.json'
import es from './i18n/es.json'
import de from './i18n/de.json'

vi.mock('./lib/supabase', () => ({ supabase: {} }))

describe.each([['es', es], ['en', en], ['de', de]])('home page in %s', (lang, messages) => {
  let page

  beforeEach(async () => {
    await i18n.changeLanguage(lang)
    window.history.pushState({}, '', `/${lang}`)
    page = document.createElement('div')
    page.innerHTML = renderToStaticMarkup(<App />)
  })

  it('links the studio name in the footer to the studio site', () => {
    const copy = page.querySelector('.footer-copy')
    expect(copy.textContent).toBe(messages.footer.rights.replace(/<\/?studio>/g, ''))
    const links = copy.querySelectorAll('a')
    expect(links).toHaveLength(1)
    expect(links[0].textContent).toBe('TikiTiki Studios')
    expect(links[0].getAttribute('href')).toBe('https://tikitikistudios.online')
  })

  it('has nothing left of itch.io', () => {
    expect(page.querySelector('.home-banner-title')).toBeTruthy()
    expect(page.querySelector('.home-banner a')).toBeNull()
    expect(page.innerHTML).not.toMatch(/itch\.io/i)
    expect(JSON.stringify(messages)).not.toMatch(/itch\.io/i)
  })
})
