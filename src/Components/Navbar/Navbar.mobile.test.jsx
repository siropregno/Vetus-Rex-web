// @vitest-environment jsdom
import React, { act } from 'react'
import { readFileSync } from 'node:fs'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))
vi.mock('../../hooks/useAuthContext', () => ({ useAuthContext: () => ({ user: { id: 'u' }, profile: { username: 'aria', role: 'admin' }, isAuthenticated: true }) }))
vi.mock('../../hooks/useFriendsNews', () => ({ useFriendsNews: () => 0 }))
vi.mock('../NotificationBell/NotificationBell', () => ({ default: () => null }))
const { default: Navbar } = await import('./Navbar')

globalThis.IS_REACT_ACT_ENVIRONMENT = true

// jsdom no entiende @media ni :hover: se aplican las reglas del celular sueltas, y :hover como una clase.
const css = readFileSync('src/Components/Navbar/Navbar.css', 'utf8').replaceAll(':hover', '.hovered')
const [desktop, mobile] = css.split('@media (max-width: 1200px) {')
const phoneCss = desktop + mobile.slice(0, mobile.lastIndexOf('}'))

let host, root, style
const visible = () => [...host.querySelectorAll('.navbar-menu a, .navbar-menu button, .dropdown-menu')]
  .filter((el) => getComputedStyle(el).visibility === 'visible').map((el) => el.textContent)
const toggle = () => act(async () => { host.querySelector('.mobile-toggle').click() })

beforeEach(async () => {
  style = document.head.appendChild(Object.assign(document.createElement('style'), { textContent: phoneCss }))
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () => { root.render(<MemoryRouter><Navbar /></MemoryRouter>) })
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); style.remove() })

describe('phone menu', () => {
  it('leaves nothing to tap while it is closed', async () => {
    expect(visible()).toEqual([])
    await toggle()
    await toggle()
    expect(visible()).toEqual([])
  })

  it('nor after tapping the account, which keeps the hover on a phone', () => {
    host.querySelector('.user-dropdown').classList.add('hovered')
    expect(visible()).toEqual([])
  })

  it('shows every option when it is open', async () => {
    await toggle()
    expect(visible()).toHaveLength(host.querySelectorAll('.navbar-menu a, .navbar-menu button, .dropdown-menu').length)
  })
})
