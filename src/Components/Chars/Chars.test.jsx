// @vitest-environment jsdom
import React, { act } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import i18n from '../../i18n/i18n'
import en from '../../i18n/en.json'
import es from '../../i18n/es.json'
import de from '../../i18n/de.json'

const getUserCharacters = vi.hoisted(() => vi.fn())
const user = vi.hoisted(() => ({ id: 'u1' }))
vi.mock('../../lib/database', () => ({ getUserCharacters, deleteCharacter: vi.fn() }))
vi.mock('../../hooks/useAuthContext', () => ({ useAuthContext: () => ({ user }) }))

const { default: Chars } = await import('./Chars')

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let host, root
const mount = () => act(async () => { root.render(<MemoryRouter><Chars /></MemoryRouter>) })
const link = () => host.querySelector('.chars-companion a')

beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.clearAllMocks() })

describe.each([['es', es], ['en', en], ['de', de]])('characters tab in %s', (lang, messages) => {
  beforeEach(async () => {
    await i18n.changeLanguage(lang)
    window.history.pushState({}, '', `/${lang}/profile`)
  })

  it('takes you to the companion when you have characters', async () => {
    getUserCharacters.mockResolvedValue({ data: [{ id: 1, player_name: 'Aria', level: 7 }], error: null })
    await mount()
    expect(link().getAttribute('href')).toBe(`/${lang}/companion`)
    expect(host.querySelector('.chars-companion').textContent).toBe(messages.chars.companionDesc + messages.chars.openCompanion)
  })

  it('does not offer it without characters: there would be nothing to see', async () => {
    getUserCharacters.mockResolvedValue({ data: [], error: null })
    await mount()
    expect(host.textContent).toContain(messages.chars.noChars)
    expect(link()).toBeNull()
  })
})
