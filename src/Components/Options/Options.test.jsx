// @vitest-environment jsdom
import React, { act } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import i18n from '../../i18n/i18n'
import es from '../../i18n/es.json'
import en from '../../i18n/en.json'
import de from '../../i18n/de.json'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { rpc } }))
vi.mock('../../hooks/useAuthContext', () => ({ useAuthContext: () => ({ profile: { id: 'u1' }, updateProfile: vi.fn(), deleteAccount: vi.fn() }) }))
const { default: Options } = await import('./Options')

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const DATA = { account: { username: 'aria' }, characters: [{ player_name: 'Ñandú' }] }
let host, root, saved
const row = (title) => [...host.querySelectorAll('.option-item')].find((item) => item.querySelector('h4').textContent === title)
const button = (texts = es) => row(texts.options.exportData).querySelector('button')
const click = () => act(async () => { button().click() })

beforeEach(async () => {
  await i18n.changeLanguage('es')
  saved = []
  URL.createObjectURL = (blob) => { saved.push({ blob }); return 'blob:datos' }
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { Object.assign(saved.at(-1), { href: this.href, name: this.download }) })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () => { root.render(<MemoryRouter><Options /></MemoryRouter>) })
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); rpc.mockReset() })

describe('export my data', () => {
  it('downloads a file with what the database returned', async () => {
    rpc.mockResolvedValue({ data: DATA, error: null })
    await click()
    expect(rpc).toHaveBeenCalledExactlyOnceWith('export_my_data')
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ href: 'blob:datos', name: expect.stringMatching(/^vetus-rex-\d{4}-\d\d-\d\d\.json$/) })
    const reader = new FileReader()
    const content = await new Promise((done) => { reader.onload = () => done(reader.result); reader.readAsText(saved[0].blob) })
    expect(JSON.parse(content)).toEqual(DATA)
    expect(host.querySelector('[role="alert"]')).toBeNull()
  })

  it('names the file with the date here, not the one in Greenwich', async () => {
    rpc.mockResolvedValue({ data: DATA, error: null })
    const { downloadMyData } = await import('../../lib/exportData')
    await downloadMyData(new Date(2026, 11, 24, 22, 30))
    await downloadMyData(new Date(2026, 11, 24, 0, 30))
    expect(saved.map(({ name }) => name)).toEqual(['vetus-rex-2026-12-24.json', 'vetus-rex-2026-12-24.json'])
  })

  it('cannot be asked twice at once', async () => {
    let answer
    rpc.mockReturnValue(new Promise((done) => { answer = done }))
    await click()
    expect(button().disabled).toBe(true)
    expect(button().textContent).toBe(es.options.downloading)
    await act(async () => { answer({ data: DATA, error: null }) })
    expect(button().disabled).toBe(false)
    expect(button().textContent).toBe(es.options.download)
  })

  it.each([
    ['the function is missing', { data: null, error: { code: 'PGRST202' } }],
    ['nothing came back', { data: null, error: null }],
  ])('says so when %s, and clears it on the next try', async (_, answer) => {
    rpc.mockResolvedValueOnce(answer).mockResolvedValueOnce({ data: DATA, error: null })
    await click()
    expect(saved).toHaveLength(0)
    expect(host.querySelector('[role="alert"]').textContent).toBe(es.options.exportFailed)
    await click()
    expect(host.querySelector('[role="alert"]')).toBeNull()
  })
})

it.each(Object.entries({ es, en, de }))('has no row that does nothing (%s)', async (lang, texts) => {
  await act(async () => { await i18n.changeLanguage(lang) })
  expect([...host.querySelectorAll('.option-item h4')].map((h) => h.textContent))
    .toEqual([texts.options.notifications, texts.options.changePassword, texts.options.exportData])
  expect([...host.querySelectorAll('.option-item button')].every((b) => !b.disabled)).toBe(true)
  expect(button(texts).textContent).toBe(texts.options.download)
})
