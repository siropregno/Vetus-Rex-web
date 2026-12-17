// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { nextPath, withNext } from './helpers'

const HOME = '/es/'

describe('nextPath', () => {
  it('goes back to a page of this site', () => {
    expect(nextPath('?next=%2Fes%2Fcompanion', HOME)).toBe('/es/companion')
    expect(nextPath('?next=%2Fen%2Fcompanion%3Ftab%3Dbag', HOME)).toBe('/en/companion?tab=bag')
  })

  it('never leaves the site', () => {
    for (const next of [
      'https://evil.example/', '//evil.example', '/\\evil.example', '/%09/evil.example',
      '/\t/evil.example', 'javascript:alert(1)', 'es/companion', '/es/companion#x', '',
    ]) {
      expect(nextPath(`?next=${encodeURIComponent(next)}`, HOME), next).toBe(HOME)
    }
  })

  it('without next goes home', () => {
    expect(nextPath('', HOME)).toBe(HOME)
    expect(nextPath('?tab=bag', HOME)).toBe(HOME)
  })

  it('round-trips with withNext', () => {
    const link = withNext('/es/login', '/es/companion?tab=char')
    expect(link).toBe('/es/login?next=%2Fes%2Fcompanion%3Ftab%3Dchar')
    expect(nextPath(link.slice(link.indexOf('?')), HOME)).toBe('/es/companion?tab=char')
    expect(withNext('/es/login', null)).toBe('/es/login')
  })
})
