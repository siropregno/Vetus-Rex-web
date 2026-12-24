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
const db = vi.hoisted(() => ({ rpc: vi.fn(), select: vi.fn(), updated: vi.fn() }))
vi.mock('../lib/supabase', () => {
  const session = { user: { id: 'u1', email: 'aria@example.com', user_metadata: {} } }
  const table = {
    select: (columns) => { db.select(columns); return { eq: () => ({ single: () => db.select.result() }) } },
    update: (values) => ({ eq: () => ({ select: () => ({ single: () => db.updated(values) }) }) }),
  }
  return { supabase: {
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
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
  it('still loads when the ban status cannot be read', async () => {
    db.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied' } })
    await mount(<SupportCreate />)
    expect(auth.profile).toMatchObject({ username: 'aria', role: 'user', banned_until: null })
    expect(notice()).toBeNull()
  })

  it('never asks the table for the ban columns: the database rejects the whole query', async () => {
    await mount(null)
    expect(db.select.mock.calls.flat().join()).not.toMatch(/ban|\*/)
  })

  it('keeps the ban after editing the profile', async () => {
    db.rpc.mockResolvedValue(status(FOREVER, 'trampa'))
    db.updated.mockResolvedValue({ data: { ...PROFILE, username: 'nueva' }, error: null })
    await mount(null)
    await act(async () => { await auth.updateProfile({ avatar_url: null }) })
    expect(auth.profile).toMatchObject({ username: 'nueva', banned_until: FOREVER, ban_reason: 'trampa' })
  })
})
