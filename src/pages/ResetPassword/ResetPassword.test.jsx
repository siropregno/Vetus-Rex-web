// @vitest-environment jsdom
import React, { act } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import i18n from '../../i18n/i18n'
import es from '../../i18n/es.json'
import en from '../../i18n/en.json'
import de from '../../i18n/de.json'
import email from '../../../supabase/templates/reset-password.html?raw'

const db = vi.hoisted(() => ({ reset: vi.fn(), verify: vi.fn(), updateUser: vi.fn(), signOut: vi.fn(), rpc: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: {
  auth: {
    getSession: async () => ({ data: { session: null }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    resetPasswordForEmail: db.reset, verifyOtp: db.verify, updateUser: db.updateUser, signOut: db.signOut,
  },
  rpc: db.rpc,
} }))

const { AuthProvider } = await import('../../contexts/AuthContext')
const { default: ResetPassword } = await import('./ResetPassword')

globalThis.IS_REACT_ACT_ENVIRONMENT = true

// Armada acá: escrita junto a un email parece una credencial de verdad y salta el aviso de secretos.
const NEXT = 'b'.repeat(10)
const LINK = '?token_hash=abc123'

let host, root
const mount = async (search = '') => {
  await act(async () => {
    root.render(<MemoryRouter initialEntries={[`/es/reset-password${search}`]}><AuthProvider><ResetPassword /></AuthProvider></MemoryRouter>)
  })
}
const fields = () => [...host.querySelectorAll('input')].map((input) => input.name)
const fill = async (value) => {
  const input = host.querySelector('input')
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  await act(async () => { setValue.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })) })
  await act(async () => { host.querySelector('form').requestSubmit() })
}
const text = (role) => host.querySelector(`[role="${role}"]`)?.textContent

beforeEach(async () => {
  await i18n.changeLanguage('es')
  for (const call of [db.reset, db.verify, db.updateUser, db.signOut]) call.mockResolvedValue({ data: {}, error: null })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.clearAllMocks() })

describe('asking for the link', () => {
  it('emails a link that comes back to this page', async () => {
    await mount()
    expect(fields()).toEqual(['email'])
    await fill('aria@example.com')
    expect(db.reset).toHaveBeenCalledExactlyOnceWith('aria@example.com', { redirectTo: expect.stringMatching(/^http.+\/[a-z]{2}\/reset-password$/) })
    expect(text('status')).toBe(es.reset.sent)
  })

  it('never looks up the email of a username', async () => {
    await mount()
    await fill('aria')
    expect(db.reset).not.toHaveBeenCalled()
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('says the same when asked twice in a minute: only accounts that exist get that error', async () => {
    db.reset.mockResolvedValue({ data: null, error: { status: 429, code: 'over_email_send_rate_limit', message: 'For security purposes, you can only request this after 41 seconds.' } })
    await mount()
    await fill('aria@example.com')
    expect(text('status')).toBe(es.reset.sent)
  })

  it.each([
    ['too many emails went out', { status: 429, code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' }, es.changePassword.wait],
    ['the email could not be sent', { status: 500, message: 'Error sending recovery email' }, es.login.noConnection],
    ['there is no connection', { status: 0, message: 'Failed to fetch' }, es.login.noConnection],
  ])('does not say it was sent when %s', async (_, error, message) => {
    db.reset.mockResolvedValue({ data: null, error })
    await mount()
    await fill('aria@example.com')
    expect(text('alert')).toBe(message)
    expect(text('status')).toBeUndefined()
  })
})

describe('coming from the link', () => {
  it('does not use the link just by opening it', async () => {
    await mount(LINK)
    expect(fields()).toEqual(['next'])
    expect(host.querySelector('input').minLength).toBe(8)
    expect(db.verify).not.toHaveBeenCalled()
  })

  it('uses the link, saves the new password and signs out the other devices', async () => {
    await mount(LINK)
    await fill(NEXT)
    expect(db.verify).toHaveBeenCalledExactlyOnceWith({ token_hash: 'abc123', type: 'recovery' })
    expect(db.updateUser).toHaveBeenCalledExactlyOnceWith({ password: NEXT })
    expect(db.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'others' })
    expect(text('status')).toBe(es.changePassword.done)
  })

  it('offers another link when this one no longer works', async () => {
    db.verify.mockResolvedValue({ data: null, error: { status: 403, code: 'otp_expired', message: 'Email link is invalid or has expired' } })
    await mount(LINK)
    await fill(NEXT)
    expect(db.updateUser).not.toHaveBeenCalled()
    expect(text('alert')).toBe(es.reset.expired)
    expect(fields()).toEqual(['email'])
    expect(host.querySelector('input').value).toBe('')
    await fill('aria@example.com')
    expect(text('status')).toBe(es.reset.sent)
  })

  it('keeps the link when it could not be checked', async () => {
    db.verify.mockResolvedValueOnce({ data: null, error: { status: 0, message: 'Failed to fetch' } })
    await mount(LINK)
    await fill(NEXT)
    expect(text('alert')).toBe(es.login.noConnection)
    await fill(NEXT)
    expect(db.verify).toHaveBeenCalledTimes(2)
    expect(text('status')).toBe(es.changePassword.done)
  })

  it.each([
    ['is the same', { status: 422, code: 'same_password' }, es.changePassword.same],
    ['is weak', { status: 422, code: 'weak_password' }, es.changePassword.weak],
  ])('lets try again when the new one %s, without using the link twice', async (_, error, message) => {
    db.updateUser.mockResolvedValueOnce({ data: null, error })
    await mount(LINK)
    await fill(NEXT)
    expect(text('alert')).toBe(message)
    expect(db.signOut).not.toHaveBeenCalled()
    await fill(`${NEXT}c`)
    expect(db.verify).toHaveBeenCalledOnce()
    expect(text('status')).toBe(es.changePassword.done)
  })
})

describe('texts', () => {
  it('has the page in the three languages', () => {
    for (const texts of [en, de]) expect(Object.keys(texts.reset)).toEqual(Object.keys(es.reset))
    for (const texts of [es, en, de]) expect(texts.login.forgot).toBeTruthy()
  })

  // ConfirmationURL gasta el enlace al abrirlo: el email tiene que llevar el código a esta página.
  it('emails the code instead of a link that is used up on opening', () => {
    expect(email).toContain('?token_hash={{ .TokenHash }}"')
    expect(email).not.toContain('ConfirmationURL')
    for (const lang of ['es', 'de']) expect(email).toContain(`"%s/${lang}/reset-password" .SiteURL`)
  })
})
