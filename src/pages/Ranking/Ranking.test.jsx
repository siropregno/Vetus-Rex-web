// @vitest-environment jsdom
import React, { act } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import i18n from '../../i18n/i18n'
import es from '../../i18n/es.json'
import en from '../../i18n/en.json'
import de from '../../i18n/de.json'

const db = vi.hoisted(() => ({ getRanking: vi.fn(), getDuelRanking: vi.fn(), getUserCharacters: vi.fn() }))
const auth = vi.hoisted(() => ({ value: { user: null, isAuthenticated: false } }))
vi.mock('../../lib/database', () => db)
vi.mock('../../hooks/useAuthContext', () => ({ useAuthContext: () => auth.value }))

const { default: Ranking } = await import('./Ranking')
const { myRankingRows } = await import('./rankingRows')

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const GOLD = [{ player_name: 'Aria', level: 9, gold: 1200, experience: 50 }, { player_name: 'Bruno', level: 4, gold: 30, experience: 90 }]
const DUELS = [
  { player_name: 'Bruno', level: 4, duels_won: 12, is_mine: false },
  { player_name: 'Aria', level: 2, duels_won: 5, is_mine: false },
  { player_name: 'Aria', level: 9, duels_won: 1, is_mine: true },
]

let host, root
const mount = async () => { await act(async () => { root.render(<Ranking />) }) }
const tab = (name) => [...host.querySelectorAll('.news-tags-filter button')].find((b) => b.textContent === name)
const open = async (name) => { await act(async () => { tab(name).click() }) }

beforeEach(async () => {
  await i18n.changeLanguage('es')
  auth.value = { user: null, isAuthenticated: false }
  db.getRanking.mockResolvedValue({ data: GOLD, error: null })
  db.getDuelRanking.mockResolvedValue({ data: DUELS, error: null })
  db.getUserCharacters.mockResolvedValue({ data: [{ id: 'a', player_name: 'Aria', level: 9, gold: 1200, experience: 50 }, { id: 'z', player_name: 'Zoe', level: 1, gold: 0, experience: 0 }] })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.clearAllMocks() })

describe('Ranking', () => {
  it('keeps gold as the first tab', async () => {
    await mount()
    expect([...host.querySelectorAll('.news-tags-filter button')].map((b) => b.textContent)).toEqual(['Oro', 'Experiencia', 'Duelos'])
    expect(db.getDuelRanking).not.toHaveBeenCalled()
    expect(host.querySelector('.ranking-value').textContent).toBe((1200).toLocaleString())
  })

  it('shows only the duels won, in the order of the database', async () => {
    await mount()
    await open('Duelos')
    const items = [...host.querySelectorAll('.ranking-item')].map((i) => i.textContent)
    expect(items[0]).toBe('#1BrunoLvl. 412 ganados')
    expect(items[2]).toBe('#3AriaLvl. 91 ganado')
  })

  it('says so when nobody has won a duel', async () => {
    db.getDuelRanking.mockResolvedValue({ data: [], error: null })
    await mount()
    await open('Duelos')
    expect(host.querySelector('.empty-state').textContent).toBe(es.ranking.noDuels)
  })

  it('gives you your own place, not that of a namesake', async () => {
    auth.value = { user: { id: 'u' }, isAuthenticated: true }
    await mount()
    await open('Duelos')
    const rows = [...host.querySelectorAll('.my-chars-row')].map((r) => r.textContent)
    expect(rows).toEqual(['Aria (Lvl. 9)1 ganado#3', 'Zoe (Lvl. 1)0 ganadosNo listado'])
  })

  // Las filas se alinean en una grilla de tres columnas: una celda de más o de menos las corre a todas.
  it('gives each of your characters its name, amount and place, in that order', async () => {
    auth.value = { user: { id: 'u' }, isAuthenticated: true }
    await mount()
    const cells = [...host.querySelectorAll('.my-chars-row')].map((row) => [...row.children].map((c) => c.textContent))
    expect(cells).toEqual([['Aria (Lvl. 9)', (1200).toLocaleString(), '#1'], ['Zoe (Lvl. 1)', '0', es.ranking.notListed]])
  })

  it('ignores a slow answer from another tab', async () => {
    let late
    await mount()
    db.getDuelRanking.mockReturnValue(new Promise((r) => { late = r }))
    await open('Duelos')
    await open('Experiencia')
    await act(async () => late({ data: DUELS, error: null }))
    expect([...host.querySelectorAll('.ranking-value')].map((v) => v.textContent)).toEqual(['50', '90'])
  })

  it('offers to try again when it fails', async () => {
    db.getDuelRanking.mockResolvedValue({ data: null, error: { message: 'x' } })
    await mount()
    await open('Duelos')
    expect(host.querySelector('.ranking-error').textContent).toContain(es.ranking.failedToLoad)
  })
})

describe('myRankingRows', () => {
  it('goes by name in the other rankings', () => {
    const mine = [{ id: 'b', player_name: 'Bruno', gold: 30 }]
    expect(myRankingRows('gold', GOLD, mine)).toEqual([{ char: mine[0], row: mine[0], position: 2 }])
  })
})

it('has the duel texts in the three languages', () => {
  const keys = ['duelsWon_one', 'duelsWon_other', 'noDuels', 'duelsNote']
  for (const m of [es, en, de]) {
    keys.forEach((k) => expect(m.ranking[k]).toBeTruthy())
    expect(m.rankingTags.duels).toBeTruthy()
  }
})
