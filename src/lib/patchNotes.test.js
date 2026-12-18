// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { fetchPatchNotes, parsePatchNotes, pickText, PATCH_NOTES_URL, PATCH_SECTIONS } from './patchNotes'
import en from '../i18n/en.json'
import es from '../i18n/es.json'
import de from '../i18n/de.json'

const line = (t) => ({ es: `${t} es`, en: `${t} en`, de: `${t} de` })
const release = (build, extra = {}) => ({
  version: '0.2.3.0', build, commit: 'abc1234', date: '2026-12-18T12:00:00Z', sources: { 'a.json': 'x' },
  added: [line('a')], modified: [], removed: [], ...extra,
})
const history = (...releases) => ({ format: 1, channel: 'staging', releases })

describe('parsePatchNotes', () => {
  it('reads what the game publishes, without the internal fields', () => {
    expect(parsePatchNotes(history(release(25)))).toEqual([
      { version: '0.2.3.0', build: 25, date: '2026-12-18T12:00:00Z', added: [line('a')], modified: [], removed: [] },
    ])
  })

  it('puts the newest build first', () => {
    expect(parsePatchNotes(history(release(24), release(27), release(25))).map((r) => r.build)).toEqual([27, 25, 24])
  })

  it('skips broken entries and keeps the rest', () => {
    const mixed = history(null, 'x', {}, release(1, { added: 'x' }), release(2, { added: [null, 'x', {}, { es: 5 }, line('ok')] }))
    expect(parsePatchNotes(mixed)).toEqual([expect.objectContaining({ build: 2, added: [line('ok')] })])
  })

  it('has no notes before the first release', () => {
    expect(parsePatchNotes(history())).toEqual([])
  })

  it('fails on something that is not the history', () => {
    for (const bad of [null, [], 'x', {}, { releases: {} }]) {
      expect(() => parsePatchNotes(bad)).toThrow()
    }
  })
})

describe('pickText', () => {
  it('uses the language, then English, then whatever there is', () => {
    expect(pickText(line('a'), 'de')).toBe('a de')
    expect(pickText({ es: 'hola', en: 'hi', de: ' ' }, 'de')).toBe('hi')
    expect(pickText({ es: 'hola' }, 'de')).toBe('hola')
    expect(pickText(null, 'de')).toBe('')
  })
})

describe('fetchPatchNotes', () => {
  afterEach(() => vi.unstubAllGlobals())
  const answer = (response) => vi.stubGlobal('fetch', vi.fn(async () => response))

  it('reads the public builds repo', async () => {
    answer(new Response(JSON.stringify(history(release(25)))))
    const { data, error } = await fetchPatchNotes()
    expect(error).toBeNull()
    expect(data[0].build).toBe(25)
    expect(fetch).toHaveBeenCalledWith(PATCH_NOTES_URL)
    expect(PATCH_NOTES_URL).toMatch(/^https:\/\/raw\.githubusercontent\.com\/.+\/patch-notes-staging\.json$/)
  })

  it('takes a missing file as no notes yet', async () => {
    answer(new Response('404: Not Found', { status: 404 }))
    expect(await fetchPatchNotes()).toEqual({ data: [], error: null })
  })

  it('reports everything else as an error', async () => {
    answer(new Response('', { status: 500 }))
    expect((await fetchPatchNotes()).error).toBeTruthy()
    answer(new Response('<html>'))
    expect((await fetchPatchNotes()).error).toBeTruthy()
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    expect((await fetchPatchNotes()).error).toBeTruthy()
  })
})

describe('texts', () => {
  it('names every section in the three languages', () => {
    const names = { en: ['Added', 'Modified', 'Removed'], es: ['Agregado', 'Modificado', 'Eliminado'], de: ['Hinzugefügt', 'Geändert', 'Entfernt'] }
    for (const [lang, messages] of Object.entries({ en, es, de })) {
      expect(PATCH_SECTIONS.map((s) => messages.patchNotes[s])).toEqual(names[lang])
    }
  })

  it('has the same keys in every language', () => {
    const keys = Object.keys(en.patchNotes).sort()
    expect(Object.keys(es.patchNotes).sort()).toEqual(keys)
    expect(Object.keys(de.patchNotes).sort()).toEqual(keys)
  })
})
