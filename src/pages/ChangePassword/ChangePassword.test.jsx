// @vitest-environment jsdom
import React, { act } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import i18n from '../../i18n/i18n'
import es from '../../i18n/es.json'
import { langPath } from '../../utils/helpers'

const db = vi.hoisted(() => ({ session: null, signIn: vi.fn(), updateUser: vi.fn(), signOut: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: {
  auth: {
    getSession: async () => ({ data: { session: db.session }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signInWithPassword: db.signIn, updateUser: db.updateUser, signOut: db.signOut,
  },
  from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { id: 'u1', username: 'aria' }, error: null }) }) }) }),
  rpc: async () => ({ data: {}, error: null }),
} }))

const { AuthProvider } = await import('../../contexts/AuthContext')
const { default: ChangePassword } = await import('./ChangePassword')

globalThis.IS_REACT_ACT_ENVIRONMENT = true

// Armadas acá: escritas junto a un email parecen credenciales de verdad y saltan los avisos de secretos.
const CURRENT = 'a'.repeat(10)
const NEXT = 'b'.repeat(10)
const SESSION = { user: { id: 'u1', email: 'aria@example.com', user_metadata: {} } }

let host, root
const mount = async (session) => {
  db.session = session
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={['/change-password']}>
        <AuthProvider>
          <Routes>
            <Route path="/change-password" element={<ChangePassword />} />
            <Route path={langPath('/login')} element={<p id="login" />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    )
  })
}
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
  window.scrollTo = vi.fn()
  for (const call of [db.signIn, db.updateUser, db.signOut]) call.mockResolvedValue({ data: {}, error: null })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.clearAllMocks() })

describe('change password', () => {
  it('sends to the login who is not signed in', async () => {
    await mount(null)
    expect(host.querySelector('#login')).not.toBeNull()
  })

  it('opens at the top', async () => {
    await mount(SESSION)
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
  })

  it('checks the current one, saves the new one and signs out the other devices', async () => {
    await mount(SESSION)
    await fill({ current: CURRENT, next: NEXT })
    expect(db.signIn).toHaveBeenCalledExactlyOnceWith({ email: 'aria@example.com', password: CURRENT })
    expect(db.updateUser).toHaveBeenCalledExactlyOnceWith({ password: NEXT })
    expect(db.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'others' })
    expect(text('status')).toBe(es.changePassword.done)
  })

  it('changes nothing if the current one is wrong', async () => {
    db.signIn.mockResolvedValue({ data: null, error: { status: 400, message: 'Invalid login credentials' } })
    await mount(SESSION)
    await fill({ current: CURRENT, next: NEXT })
    expect(db.updateUser).not.toHaveBeenCalled()
    expect(text('alert')).toBe(es.changePassword.wrongCurrent)
  })

  it('does not blame the current one when there is no connection', async () => {
    db.signIn.mockResolvedValue({ data: null, error: { status: 0, message: 'Failed to fetch' } })
    await mount(SESSION)
    await fill({ current: CURRENT, next: NEXT })
    expect(text('alert')).toBe(es.login.noConnection)
  })

  it('asks for the same length as signing up', async () => {
    await mount(SESSION)
    expect(host.querySelector('input[name="next"]').minLength).toBe(8)
  })

  it.each([
    ['is the same', { status: 422, code: 'same_password' }, es.changePassword.same],
    ['is weak', { status: 422, code: 'weak_password' }, es.changePassword.weak],
    ['came too soon', { status: 429 }, es.changePassword.wait],
    ['could not be sent', { status: 0, message: 'Failed to fetch' }, es.login.noConnection],
  ])('explains when the new one %s', async (_, error, message) => {
    db.updateUser.mockResolvedValue({ data: null, error })
    await mount(SESSION)
    await fill({ current: CURRENT, next: NEXT })
    expect(text('alert')).toBe(message)
    expect(db.signOut).not.toHaveBeenCalled()
  })
})
