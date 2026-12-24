// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import i18n from '../../i18n/i18n'

const auth = vi.hoisted(() => ({ value: {} }))
vi.mock('../../lib/supabase', () => ({ supabase: {} }))
vi.mock('../../hooks/useAuthContext', () => ({ useAuthContext: () => auth.value }))
vi.mock('../../hooks/useFriendsNews', () => ({ useFriendsNews: () => 0 }))
vi.mock('../NotificationBell/NotificationBell', () => ({ default: () => null }))

const { default: Navbar } = await import('./Navbar')

const render = (role) => {
  auth.value = { user: { id: 'u' }, profile: { username: 'aria', role }, isAuthenticated: true }
  const page = document.createElement('div')
  page.innerHTML = renderToStaticMarkup(<MemoryRouter><Navbar /></MemoryRouter>)
  return page
}

describe('account menu', () => {
  it.each([['user', 5], ['moderator', 6], ['admin', 6]])('has a line between every option for a %s', (role, options) => {
    const kinds = [...render(role).querySelector('.dropdown-menu').children].map((c) => (c.matches('.dropdown-divider') ? '-' : 'o')).join('')
    expect(kinds).toBe(Array(options).fill('o').join('-'))
  })

  it.each(['es', 'en', 'de'])('has the companion in %s, right after the friends', async (lang) => {
    await i18n.changeLanguage(lang)
    const labels = [...render('user').querySelectorAll('.dropdown-menu .dropdown-item')].map((b) => b.textContent)
    expect(labels.slice(0, 3)).toEqual([i18n.t('nav.myProfile'), i18n.t('nav.friends'), i18n.t('companion.title')])
  })
})
