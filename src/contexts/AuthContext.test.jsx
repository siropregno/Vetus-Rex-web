// @vitest-environment jsdom
import React, { act } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import i18n from '../i18n/i18n'
import es from '../i18n/es.json'
import en from '../i18n/en.json'
import de from '../i18n/de.json'

const PROFILE = { id: 'u1', username: 'aria', avatar_url: null, role: 'user' }
const db = vi.hoisted(() => ({ rpc: vi.fn(), select: vi.fn(), updated: vi.fn(), signIn: vi.fn() }))
vi.mock('../lib/supabase', () => {
  const session = { user: { id: 'u1', email: 'aria@example.com', user_metadata: {}, created_at: '2026-03-12T12:39:37Z' } }
  const table = {
    select: (columns) => { db.select(columns); return { eq: () => ({ single: () => db.select.result() }) } },
    update: (values) => ({ eq: () => ({ select: (columns) => { db.select(columns ?? '*'); return { single: () => db.updated(values) } } }) }),
  }
  return { supabase: {
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signInWithPassword: db.signIn,
      updateUser: async () => ({ error: null }),
    },
    from: () => table,
    rpc: db.rpc,
  } }
})

const { AuthProvider } = await import('./AuthContext')
const { useAuthContext } = await import('../hooks/useAuthContext')
const { default: SupportCreate } = await import('../pages/Support/SupportCreate')
const { default: ForumCreate } = await import('../pages/Forum/ForumCreate')
const { default: Info } = await import('../Components/Info/Info')
const { default: Options } = await import('../Components/Options/Options')

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const inDays = (days) => new Date(Date.now() + days * 86_400_000).toISOString()
const status = (banned_until, ban_reason = null) => ({ data: { banned_until, ban_reason, role: 'user' }, error: null })
const FOREVER = '9999-12-31T23:59:59+00:00'

let host, root, auth
const Probe = () => { auth = useAuthContext(); return null }
const mount = async (page) => {
  await act(async () => { root.render(<AuthProvider><MemoryRouter><Probe />{page}</MemoryRouter></AuthProvider>) })
}
const notice = () => host.querySelector('.suspended-banner')

beforeEach(async () => {
  await i18n.changeLanguage('es')
  db.select.result = async () => ({ data: PROFILE, error: null })
  db.rpc.mockResolvedValue(status(null))
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.clearAllMocks() })

describe('ban notice', () => {
  it.each([
    ['the profile', () => <Info />],
    ['a new ticket', () => <SupportCreate />],
    ['a new forum post', () => <ForumCreate />],
  ])('tells a banned player until when and why on %s', async (_, page) => {
    const until = inDays(3)
    db.rpc.mockResolvedValue(status(until, 'Insultos en el chat'))
    await mount(page())
    expect(db.rpc).toHaveBeenCalledWith('current_profile_status')
    expect(notice().textContent).toContain(es.common.accountSuspended)
    expect(notice().textContent).toContain(new Date(until).toLocaleDateString())
    expect(notice().textContent).toContain('Insultos en el chat')
  })

  it.each([['es', es], ['en', en], ['de', de]])('says a permanent ban is permanent in %s', async (lang, messages) => {
    await i18n.changeLanguage(lang)
    db.rpc.mockResolvedValue(status(FOREVER))
    await mount(<SupportCreate />)
    expect(notice().textContent).toContain(messages.common.banPermanent)
    expect(notice().textContent).not.toContain('9999')
  })

  it.each([['nobody banned', null], ['a ban that ended', inDays(-1)]])('shows the form with %s', async (_, until) => {
    db.rpc.mockResolvedValue(status(until, 'viejo'))
    await mount(<SupportCreate />)
    expect(notice()).toBeNull()
    expect(host.querySelector('form')).toBeTruthy()
  })
})

describe('profile', () => {
  it('still loads when the private fields cannot be read', async () => {
    db.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied' } })
    await mount(<SupportCreate />)
    expect(auth.profile).toMatchObject({ username: 'aria', role: 'user', banned_until: null })
    expect(notice()).toBeNull()
  })

  it('shows since when you are a member', async () => {
    await mount(<Info />)
    const expected = new Date('2026-03-12T12:39:37Z').toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    expect(host.querySelector('.account-info .value').textContent).toBe(expected)
  })

  it('shows the username and the email, and only lets you change the photo', async () => {
    await mount(<Info />)
    expect([...host.querySelectorAll('.field-value')].map((f) => f.textContent)).toEqual(['aria@example.com', 'aria'])
    expect([...host.querySelectorAll('input')].map((i) => i.type)).toEqual(['file'])
    expect(host.querySelectorAll('form, button')).toHaveLength(0)
  })

  it('only asks for readable columns, when loading and when saving', async () => {
    db.updated.mockResolvedValue({ data: PROFILE, error: null })
    await mount(null)
    await act(async () => { await auth.updateProfile({ avatar_url: null }) })
    expect(db.select.mock.calls.flat()).toEqual(Array(2).fill('id, username, avatar_url, role'))
  })

  it('saves only what changed and keeps the ban', async () => {
    db.rpc.mockResolvedValue(status(FOREVER, 'trampa'))
    db.updated.mockResolvedValue({ data: { ...PROFILE, avatar_url: 'foto.png' }, error: null })
    await mount(null)
    await act(async () => { await auth.updateProfile({ avatar_url: 'foto.png' }) })
    expect(db.updated).toHaveBeenCalledWith({ avatar_url: 'foto.png' })
    expect(auth.profile).toMatchObject({ avatar_url: 'foto.png', banned_until: FOREVER, ban_reason: 'trampa' })
  })
})

it('says why a photo was not accepted, as plain text', async () => {
  await mount(<Info />)
  const input = host.querySelector('input[type="file"]')
  Object.defineProperty(input, 'files', { value: [new File(['x'], 'nota.txt', { type: 'text/plain' })] })
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
  const alert = host.querySelector('[role="alert"]')
  expect(alert.textContent).toBe(es.info.invalidImage)
  expect(alert.className).toBe('error-message')
})

describe('news email switch', () => {
  const toggle = () => host.querySelector('.toggle-switch input')

  it('shows the saved preference and stays where you leave it', async () => {
    db.rpc.mockResolvedValue({ data: { banned_until: null, ban_reason: null, role: 'user', email_notifications: false }, error: null })
    db.updated.mockResolvedValue({ data: PROFILE, error: null })
    await mount(<Options />)
    expect(toggle().checked).toBe(false)
    await act(async () => { toggle().click() })
    expect(db.updated).toHaveBeenCalledWith({ email_notifications: true })
    expect(toggle().checked).toBe(true)
  })

  it('goes back if the save fails', async () => {
    db.updated.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied' } })
    await mount(<Options />)
    await act(async () => { toggle().click() })
    expect(toggle().checked).toBe(true)
  })
})

describe('delete account', () => {
  const zone = () => host.querySelector('.danger-item')

  it.each([
    ['open', 'an account in good standing', null, false, es.options.deleteAccountDesc],
    ['closed', 'a suspended account', FOREVER, true, es.options.deleteSuspended],
    ['open', 'a suspension that ended', inDays(-1), false, es.options.deleteAccountDesc],
  ])('is %s for %s', async (_, __, until, disabled, text) => {
    db.rpc.mockResolvedValue(status(until))
    await mount(<Options />)
    expect(zone().querySelector('button').disabled).toBe(disabled)
    expect(zone().textContent).toContain(text)
  })
})

describe('sign in', () => {
  const signIn = async (who) => { let result; await act(async () => { result = await auth.signIn(who, 'secret') }); return result }
  beforeEach(async () => {
    db.signIn.mockResolvedValue({ data: {}, error: null })
    await mount(null)
    db.rpc.mockClear()
  })

  it('finds the email of a username', async () => {
    db.rpc.mockResolvedValue({ data: 'aria@example.com', error: null })
    expect((await signIn('aria')).error).toBeNull()
    expect(db.rpc).toHaveBeenCalledWith('get_email_by_username', { p_username: 'aria' })
    expect(db.signIn).toHaveBeenCalledWith({ email: 'aria@example.com', password: 'secret' })
  })

  it('goes straight in with an email', async () => {
    await signIn('aria@example.com')
    expect(db.rpc).not.toHaveBeenCalled()
    expect(db.signIn).toHaveBeenCalledWith({ email: 'aria@example.com', password: 'secret' })
  })

  it('gives the same error for an unknown username as for a wrong password', async () => {
    db.rpc.mockResolvedValue({ data: null, error: null })
    const unknown = await signIn('nadie')
    expect(db.signIn).not.toHaveBeenCalled()
    db.rpc.mockResolvedValue({ data: 'aria@example.com', error: null })
    db.signIn.mockResolvedValue({ data: null, error: { status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' } })
    expect((await signIn('aria')).error.message).toBe(unknown.error.message)
  })

  it('keeps the real error when it is not about the password', async () => {
    const down = { status: 503, message: '{}' }
    db.signIn.mockResolvedValue({ data: null, error: down })
    expect((await signIn('aria@example.com')).error).toBe(down)
    const offline = { code: '', message: 'TypeError: Failed to fetch' }
    db.rpc.mockResolvedValue({ data: null, error: offline })
    expect((await signIn('aria')).error).toBe(offline)
  })
})
