// @vitest-environment jsdom
import React, { act } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import i18n from '../../i18n/i18n'
import en from '../../i18n/en.json'
import es from '../../i18n/es.json'
import de from '../../i18n/de.json'

const signUp = vi.hoisted(() => vi.fn())
vi.mock('../../hooks/useAuthContext', () => ({ useAuthContext: () => ({ signUp, user: null }) }))

const { default: Register } = await import('./Register')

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
const submit = () => act(async () => { host.querySelector('form').requestSubmit() })

beforeEach(async () => {
  await i18n.changeLanguage('es')
  signUp.mockResolvedValue({ error: null })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () => { root.render(<MemoryRouter><Register /></MemoryRouter>) })
  await type('username', 'aria')
  await type('email', 'aria@example.com')
  await type('password', 'secreta1')
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.clearAllMocks() })

describe('sign up errors', () => {
  const alert = () => host.querySelector('[role="alert"]')?.textContent ?? ''
  const send = async () => { await act(async () => { field('agreement').click() }); await submit() }

  it.each(['the-last-warrior', 'the last', 'ñandu', 'aria!'])('explains that %s is not a valid username, without sending it', async (name) => {
    await type('username', name)
    await send()
    expect(signUp).not.toHaveBeenCalled()
    expect(alert()).toContain(es.register.usernameInvalid)
  })

  it('accepts letters, numbers and underscores', async () => {
    await type('username', 'The_Last_Warrior1')
    await send()
    expect(signUp).toHaveBeenCalledOnce()
    expect(alert()).toBe('')
  })

  it.each([
    ['the database rejects the account', { status: 500, message: '{}' }, es.register.rejected],
    ['the server is down', { status: 503, message: '{}' }, es.register.unexpectedError],
    ['there is no connection', { status: 0, message: 'Failed to fetch' }, es.register.unexpectedError],
    ['the email is taken', { status: 422, code: 'user_already_exists', message: 'User already registered' }, es.register.emailTaken],
    ['Supabase explains it', { status: 429, message: 'Too many requests' }, 'Too many requests'],
  ])('says something readable when %s', async (_, error, text) => {
    signUp.mockResolvedValue({ error })
    await send()
    expect(alert()).toContain(text)
    expect(alert()).not.toContain('{}')
  })
})

describe('user agreement at sign up', () => {
  it('starts unchecked and creates no account until it is accepted', async () => {
    expect(field('agreement').checked).toBe(false)
    await submit()
    expect(signUp).not.toHaveBeenCalled()
    await act(async () => { field('agreement').click() })
    await submit()
    expect(signUp).toHaveBeenCalledExactlyOnceWith('aria@example.com', 'secreta1', { username: 'aria' })
  })

  it.each([['es', es], ['en', en], ['de', de]])('links the text in %s, in a new tab so the form is not lost', async (lang, messages) => {
    await act(async () => { await i18n.changeLanguage(lang) })
    const label = host.querySelector('.register-agreement')
    expect(label.textContent).toBe(messages.agreement.checkbox.replace(/<\/?doc>/g, ''))
    const link = label.querySelector('a')
    expect(link.textContent).toBe(messages.agreement.title)
    expect(link.getAttribute('href')).toMatch(/^\/[a-z]{2}\/terms$/)
    expect(link.target).toBe('_blank')
  })
})
