// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import i18n from '../../i18n/i18n'
import Downloads from './Downloads'
import { DOWNLOADS } from '../../lib/downloads'
import en from '../../i18n/en.json'
import es from '../../i18n/es.json'
import de from '../../i18n/de.json'

const BUILDS = 'https://github.com/siropregno/vetus-rex-builds/releases/download/staging-latest'

const render = () => {
  const el = document.createElement('div')
  el.innerHTML = renderToStaticMarkup(<Downloads />)
  return el
}

describe('DOWNLOADS', () => {
  it('has the installer of each system', () => {
    expect(Object.fromEntries(DOWNLOADS.map(({ os, url }) => [os, url]))).toEqual({
      windows: `${BUILDS}/VetusRexInstaller-win.exe`,
      linux: `${BUILDS}/VetusRexInstaller-linux.deb`,
    })
  })
})

describe.each([['es', es], ['en', en], ['de', de]])('Downloads page in %s', (lang, messages) => {
  beforeEach(() => i18n.changeLanguage(lang))

  it('pairs each system with its own icon, text and installer', () => {
    const cards = [...render().querySelectorAll('.download-card')]
    expect(cards).toHaveLength(DOWNLOADS.length)
    cards.forEach((card, i) => {
      const { os, name, url } = DOWNLOADS[i]
      expect(card.querySelector('h2').textContent).toBe(name)
      expect(card.querySelector('img').getAttribute('src')).toContain(`os-${os}`)
      expect(card.querySelector('p').textContent).toBe(messages.downloads[os])
      const link = card.querySelector('a')
      expect(link.getAttribute('href')).toBe(url)
      expect(link.getAttribute('aria-label')).toBe(messages.downloads.buttonFor.replace('{{os}}', name))
    })
  })

  it('has every text in this language, menu label included', () => {
    expect(messages.nav.downloads).toBeTruthy()
    expect(Object.keys(messages.downloads).sort()).toEqual(Object.keys(en.downloads).sort())
    expect(render().textContent).not.toMatch(/downloads\.|\{\{/)
  })
})
