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

  it('opens with the way into the game and the Discord server', () => {
    const [download, discord, ...rest] = page.querySelectorAll('.home-banner a')
    expect(rest).toHaveLength(0)
    expect(download.textContent).toBe(messages.home.bannerCta)
    expect(download.getAttribute('href')).toBe(`/${lang}/downloads`)
    expect(discord.textContent.trim()).toBe('Discord')
    expect(discord.getAttribute('href')).toBe('https://discord.gg/hUP57ceaRR')
    expect(discord.getAttribute('rel')).toContain('noopener')
  })

  it('links Discord and the companion in the footer', () => {
    expect(page.querySelector('.footer-socials a[aria-label="Discord"]').getAttribute('href')).toBe('https://discord.gg/hUP57ceaRR')
    const companion = page.querySelector(`.footer-links a[href="/${lang}/companion"]`)
    expect(companion.textContent).toBe(messages.companion.title)
  })

  it('has nothing left of itch.io', () => {
    expect(page.querySelector('.home-banner-title')).toBeTruthy()
    expect(page.innerHTML).not.toMatch(/itch\.io/i)
    expect(JSON.stringify(messages)).not.toMatch(/itch\.io/i)
  })
})
