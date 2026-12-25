// @vitest-environment jsdom
import React, { act } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import i18n from '../../i18n/i18n'
import en from '../../i18n/en.json'
import es from '../../i18n/es.json'
import de from '../../i18n/de.json'

const signIn = vi.hoisted(() => vi.fn())
vi.mock('../../hooks/useAuthContext', () => ({ useAuthContext: () => ({ signIn, user: null }) }))

const { default: Login } = await import('./Login')

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let host, root
const field = (name) => host.querySelector(`input[name="${name}"]`)
const type = async (name, value) => {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  await act(async () => {
    setValue.call(field(name), value)
    field(name).dispatchEvent(new Event('input', { bubbles: true }))
  })
}
// requestSubmit() revisa los campos como el navegador al tocar el botón: si uno no vale, no envía nada.
const submit = () => act(async () => { host.querySelector('form').requestSubmit() })

beforeEach(async () => {
  await i18n.changeLanguage('es')
  signIn.mockResolvedValue({ error: null })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () => { root.render(<MemoryRouter><Login /></MemoryRouter>) })
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.clearAllMocks() })

describe('login form', () => {
  it.each([['a username', 'aria'], ['an email', 'aria@example.com']])('lets you in with %s', async (_, identifier) => {
    await type('email', identifier)
    await type('password', 'secreta1')
    await submit()
    expect(signIn).toHaveBeenCalledExactlyOnceWith(identifier, 'secreta1')
  })

  it('sends nothing while the user or the password is missing', async () => {
    await submit()
    await type('email', 'aria')
    await submit()
    expect(signIn).not.toHaveBeenCalled()
  })

  it.each([['es', es], ['en', en], ['de', de]])('says in %s that the user or the password is wrong', async (lang, messages) => {
    await act(async () => { await i18n.changeLanguage(lang) })
    signIn.mockResolvedValue({ error: new Error('Invalid credentials') })
    await type('email', 'aria')
    await type('password', 'secreta1')
    await submit()
    expect(host.querySelector('[role="alert"]').textContent).toBe(messages.login.invalid)
  })

  it.each([
    ['there is no connection', { status: 0, message: 'Failed to fetch' }, es.login.noConnection],
    ['the username lookup fails', { code: '', message: 'TypeError: Failed to fetch' }, es.login.noConnection],
    ['the server is down', { status: 503, message: '{}' }, es.login.noConnection],
    ['there were too many attempts', { status: 429, message: 'Request rate limit reached' }, es.login.unexpectedError],
  ])('does not blame the password when %s', async (_, error, text) => {
    signIn.mockResolvedValue({ error })
    await type('email', 'aria')
    await type('password', 'secreta1')
    await submit()
    expect(host.querySelector('[role="alert"]').textContent).toBe(text)
  })

  it('tells password managers which field is which', () => {
    expect(field('email').autocomplete).toBe('username')
    expect(field('password').autocomplete).toBe('current-password')
  })

  it.each([['es', es, /usuario/], ['en', en, /username/], ['de', de, /Benutzername/]])('says in %s that the username works too', async (lang, messages, word) => {
    await act(async () => { await i18n.changeLanguage(lang) })
    expect(field('email').placeholder).toBe(messages.login.emailPlaceholder)
    expect(field('email').placeholder).toMatch(word)
  })
})
