// @vitest-environment jsdom
import React, { act } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import i18n from '../../i18n/i18n'
import es from '../../i18n/es.json'

const db = vi.hoisted(() => ({ session: null, signIn: vi.fn(), updateUser: vi.fn(), signOut: vi.fn(), reset: vi.fn(), rpc: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: {
  auth: {
    getSession: async () => ({ data: { session: db.session }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signInWithPassword: db.signIn, updateUser: db.updateUser, signOut: db.signOut, resetPasswordForEmail: db.reset,
  },
  from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { id: 'u1', username: 'aria' }, error: null }) }) }) }),
  rpc: db.rpc,
} }))

const { AuthProvider } = await import('../../contexts/AuthContext')
const { default: ResetPassword } = await import('./ResetPassword')

globalThis.IS_REACT_ACT_ENVIRONMENT = true

// Armadas acá: escritas junto a un email parecen credenciales de verdad y saltan los avisos de secretos.
const CURRENT = 'a'.repeat(10)
const NEXT = 'b'.repeat(10)

const session = (method) => ({
  access_token: ['{}', JSON.stringify({ sub: 'u1', amr: method && [{ method, timestamp: 1 }] })].map((part) => btoa(part)).join('.') + '.x',
  user: { id: 'u1', email: 'aria@example.com', user_metadata: {} },
})
let host, root
const mount = async (current) => {
  db.session = current
  await act(async () => { root.render(<MemoryRouter><AuthProvider><ResetPassword /></AuthProvider></MemoryRouter>) })
}
const fields = () => [...host.querySelectorAll('input')].map((input) => input.name)
const fill = async (values) => {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  for (const [name, value] of Object.entries(values)) {
    const input = host.querySelector(`input[name="${name}"]`)
    await act(async () => { setValue.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })) })
  }
  await act(async () => { host.querySelector('form').requestSubmit() })
}
const text = (role) => host.querySelector(`[role="${role}"]`)?.textContent

beforeEach(async () => {
  await i18n.changeLanguage('es')
  window.location.hash = ''
  db.rpc.mockResolvedValue({ data: {}, error: null })
  for (const call of [db.signIn, db.updateUser, db.signOut, db.reset]) call.mockResolvedValue({ data: {}, error: null })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.clearAllMocks() })

describe('forgotten password', () => {
  it('emails a link that comes back to this page', async () => {
    await mount(null)
    expect(fields()).toEqual(['identifier'])
    await fill({ identifier: ' aria@example.com ' })
    expect(db.reset).toHaveBeenCalledExactlyOnceWith('aria@example.com', { redirectTo: expect.stringMatching(/^http.+\/[a-z]{2}\/reset-password$/) })
    expect(text('status')).toBe(es.reset.sent)
  })

  it('works with the username, and does not tell whether the account exists', async () => {
    await mount(null)
    db.rpc.mockResolvedValue({ data: null, error: null })
    await fill({ identifier: 'nadie' })
    expect(db.rpc).toHaveBeenCalledWith('get_email_by_username', { p_username: 'nadie' })
    expect(db.reset).not.toHaveBeenCalled()
    expect(text('status')).toBe(es.reset.sent)
  })

  it('says when the link no longer works', async () => {
    window.location.hash = '#error=access_denied&error_code=otp_expired'
    await mount(null)
    expect(text('alert')).toBe(es.reset.expired)
    expect(fields()).toEqual(['identifier'])
  })

  it('does not ask for the old password to who came from the link', async () => {
    await mount(session('otp'))
    expect(fields()).toEqual(['next'])
    await fill({ next: NEXT })
    expect(db.signIn).not.toHaveBeenCalled()
    expect(db.updateUser).toHaveBeenCalledExactlyOnceWith({ password: NEXT })
    expect(text('status')).toBe(es.reset.done)
  })
})

describe('change password', () => {
  it.each([['with the password', 'password'], ['in a way the token does not say', undefined]])('asks for the current one to who signed in %s', async (_, method) => {
    await mount(session(method))
    expect(fields()).toEqual(['current', 'next'])
  })

  it('checks the current one, saves the new one and signs out the other devices', async () => {
    await mount(session('password'))
    await fill({ current: CURRENT, next: NEXT })
    expect(db.signIn).toHaveBeenCalledExactlyOnceWith({ email: 'aria@example.com', password: CURRENT })
    expect(db.updateUser).toHaveBeenCalledExactlyOnceWith({ password: NEXT })
    expect(db.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'others' })
    expect(text('status')).toBe(es.reset.done)
  })

  it('changes nothing if the current one is wrong', async () => {
    db.signIn.mockResolvedValue({ data: null, error: { status: 400, message: 'Invalid login credentials' } })
    await mount(session('password'))
    await fill({ current: 'otra', next: NEXT })
    expect(db.updateUser).not.toHaveBeenCalled()
    expect(text('alert')).toBe(es.reset.wrongCurrent)
  })

  it('asks for the same length as signing up', async () => {
    await mount(session('otp'))
    expect(host.querySelector('input[name="next"]').minLength).toBe(8)
  })

  it.each([
    ['is the same', { status: 422, code: 'same_password' }, es.reset.same],
    ['is weak', { status: 422, code: 'weak_password' }, es.reset.weak],
    ['came too soon', { status: 429 }, es.reset.wait],
    ['could not be sent', { status: 0, message: 'Failed to fetch' }, es.login.noConnection],
  ])('explains when the new one %s', async (_, error, message) => {
    db.updateUser.mockResolvedValue({ data: null, error })
    await mount(session('otp'))
    await fill({ next: NEXT })
    expect(text('alert')).toBe(message)
    expect(db.signOut).not.toHaveBeenCalled()
  })
})
