// @vitest-environment jsdom
import React, { act } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import i18n from '../../i18n/i18n'
import es from '../../i18n/es.json'
import { AGREEMENT_VERSION } from '../../lib/agreement'

const db = vi.hoisted(() => ({ user: null, updateUser: vi.fn(), signOut: vi.fn(), signUp: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: {
  auth: {
    getSession: async () => ({ data: { session: db.user && { user: db.user } }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    updateUser: db.updateUser, signOut: db.signOut, signUp: db.signUp,
  },
  from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { id: 'u1', username: 'aria' }, error: null }) }) }) }),
  rpc: async () => ({ data: {}, error: null }),
} }))

const { AuthProvider } = await import('../../contexts/AuthContext')
const { useAuthContext } = await import('../../hooks/useAuthContext')
const { default: AgreementGate } = await import('./AgreementGate')

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const account = (user_metadata = {}) => ({ id: 'u1', email: 'aria@example.com', user_metadata })
let host, root, auth
const Probe = () => { auth = useAuthContext(); return null }
const mount = async (user, path = '/es') => {
  db.user = user
  await act(async () => { root.render(<MemoryRouter initialEntries={[path]}><AuthProvider><Probe /><AgreementGate /></AuthProvider></MemoryRouter>) })
}
const dialog = () => host.querySelector('[role="dialog"]')
const press = (text) => act(async () => { [...host.querySelectorAll('button')].find((b) => b.textContent === text).click() })

beforeEach(async () => {
  await i18n.changeLanguage('es')
  db.updateUser.mockImplementation(async ({ data }) => ({ data: { user: account(data) }, error: null }))
  db.signOut.mockResolvedValue({ error: null })
  db.signUp.mockResolvedValue({ data: {}, error: null })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.clearAllMocks() })

describe('user agreement dialog', () => {
  it.each([
    ['an account from before the agreement', {}],
    ['an account that accepted another version', { agreement_version: '2020-01-01' }],
  ])('asks %s', async (_, metadata) => {
    await mount(account(metadata))
    expect(dialog().textContent).toContain(es.agreement.title)
    expect(document.body.classList.contains('modal-open')).toBe(true)
  })

  it.each([
    ['a visitor', null, '/es'],
    ['who already accepted', account({ agreement_version: AGREEMENT_VERSION }), '/es'],
    ['who is reading it', account(), '/es/terms'],
    ['who is recovering the password', account(), '/es/reset-password'],
  ])('leaves alone %s', async (_, user, path) => {
    await mount(user, path)
    expect(dialog()).toBeNull()
  })

  it('saves the version and the date in the account, and closes', async () => {
    await mount(account())
    await press(es.agreement.accept)
    const { data } = db.updateUser.mock.calls[0][0]
    expect(data.agreement_version).toBe(AGREEMENT_VERSION)
    expect(Math.abs(Date.now() - Date.parse(data.agreement_accepted_at))).toBeLessThan(5000)
    expect(dialog()).toBeNull()
    expect(document.body.classList.contains('modal-open')).toBe(false)
    expect(db.signOut).not.toHaveBeenCalled()
  })

  it('stays open and says so if it could not be saved', async () => {
    db.updateUser.mockResolvedValue({ data: { user: null }, error: { message: 'sin red' } })
    await mount(account())
    await press(es.agreement.accept)
    expect(dialog().querySelector('[role="alert"]').textContent).toBe(es.agreement.failed)
  })

  it('signs out who does not accept, without saving anything', async () => {
    await mount(account())
    await press(es.agreement.decline)
    expect(db.signOut).toHaveBeenCalledOnce()
    expect(db.updateUser).not.toHaveBeenCalled()
    expect(dialog()).toBeNull()
  })

  it('does not close by accident with Escape or a click outside', async () => {
    await mount(account())
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      host.querySelector('.modal-overlay').click()
    })
    expect(dialog()).toBeTruthy()
    expect(db.signOut).not.toHaveBeenCalled()
  })
})

it('a new account is created with the agreement already accepted', async () => {
  await mount(null)
  await act(async () => { await auth.signUp('aria@example.com', 'secreta1', { username: 'aria' }) })
  expect(db.signUp.mock.calls[0][0].options.data).toMatchObject({ username: 'aria', agreement_version: AGREEMENT_VERSION })
})
