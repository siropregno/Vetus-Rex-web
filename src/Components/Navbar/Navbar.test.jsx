// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import '../../i18n/i18n'

const auth = vi.hoisted(() => ({ value: {} }))
vi.mock('../../lib/supabase', () => ({ supabase: {} }))
vi.mock('../../hooks/useAuthContext', () => ({ useAuthContext: () => auth.value }))
vi.mock('../../hooks/useFriendsNews', () => ({ useFriendsNews: () => 0 }))
vi.mock('../NotificationBell/NotificationBell', () => ({ default: () => null }))

const { default: Navbar } = await import('./Navbar')

describe('account menu', () => {
  it.each([['user', 4], ['moderator', 5], ['admin', 5]])('has a line between every option for a %s', (role, options) => {
    auth.value = { user: { id: 'u' }, profile: { username: 'aria', role }, isAuthenticated: true }
    const page = document.createElement('div')
    page.innerHTML = renderToStaticMarkup(<MemoryRouter><Navbar /></MemoryRouter>)
    const kinds = [...page.querySelector('.dropdown-menu').children].map((c) => (c.matches('.dropdown-divider') ? '-' : 'o')).join('')
    expect(kinds).toBe(Array(options).fill('o').join('-'))
  })
})
