import { describe, expect, it } from 'vitest'
import {
  channelName, readLiveState, gameInChannel, liveFor, withLive, markerSet, markerClear, worldAt,
  normWorld, FRESH_MS, STATE_VERSION,
} from './companionLive'
import { mapFraction, readMarker } from './companion'

// Lo que manda el juego (CompanionLink.snapshot).
const state = (over = {}) => ({
  v: 1, char: 'c1', name: 'Elanor', world: 'world-00', zone: 'Golden Forest', t: 1,
  x: 12.3, z: -56.8, yaw: 90, hp: 80, hpMax: 120, mp: 30, mpMax: 50, lvl: 4, xp: 950, next: 600, dead: false,
  marker: { x: 100, z: -40, shared: true },
  party: [{ n: 'Bruma', x: 1, z: 2 }, { n: 'roto' }],
  marks: [{ n: 'Bruma', x: 5, z: 6 }],
  pings: [{ k: 0, x: 3, z: 4 }, { k: 9, x: 1, z: 1 }],
  ...over,
})

describe('el estado del juego', () => {
  it('se lee y se valida', () => {
    const s = readLiveState(state())
    expect(s.pos).toEqual({ x: 12.3, z: -56.8 })
    expect(s.yaw).toBe(90)
    expect([s.hp, s.maxHp, s.mana, s.maxMana, s.level, s.experience]).toEqual([80, 120, 30, 50, 4, 950])
    expect(s.marker).toEqual({ x: 100, z: -40, shared: true })
    expect(s.party).toEqual([{ x: 1, z: 2, n: 'Bruma' }])
    expect(s.marks).toEqual([{ x: 5, z: 6, n: 'Bruma' }])
    expect(s.pings).toEqual([{ x: 3, z: 4, k: 0 }, { x: 1, z: 1, k: 2 }])
  })
  it('sin marcador, en la mazmorra o roto', () => {
    expect(readLiveState(state({ marker: null })).marker).toBeNull()
    expect(readLiveState(state({ world: 'dungeon_cave', x: 'x' })).pos).toBeNull()
    expect(readLiveState(state({ world: 'dungeon_cave' })).world).toBe('dungeon_cave')
    expect(readLiveState(null)).toBeNull()
    expect(readLiveState({})).toBeNull()
    expect(readLiveState(state({ v: STATE_VERSION + 1 })), 'una versión más nueva se ignora').toBeNull()
    expect(readLiveState(state({ party: 'x', pings: [null] })).party).toEqual([])
  })
})

describe('el canal', () => {
  it('uno por cuenta', () => {
    expect(channelName('u1')).toBe('companion:u1')
  })
  it('el juego se ve en la presencia', () => {
    expect(gameInChannel({ 'phone-1': [{ kind: 'phone', map: true }], game: [{ kind: 'game', char: 'c1', name: 'Elanor' }] }))
      .toEqual({ char: 'c1', name: 'Elanor' })
    expect(gameInChannel({ 'phone-1': [{ kind: 'phone' }] })).toBeNull()
    expect(gameInChannel(null)).toBeNull()
  })
  it('en vivo: reciente y del mismo personaje', () => {
    const live = { ...readLiveState(state()), at: 1000 }
    expect(liveFor(live, 'c1', 1000 + FRESH_MS - 1)).toBe(true)
    expect(liveFor(live, 'c1', 1000 + FRESH_MS + 1), 'viejo').toBe(false)
    expect(liveFor(live, 'c2', 1001), 'otro personaje').toBe(false)
    expect(liveFor(null, 'c1', 1)).toBe(false)
  })
})

describe('lo guardado con lo en vivo encima', () => {
  const saved = { id: 'c1', level: 3, experience: 500, xp: {}, hp: 10, maxHp: 100, mana: 1, maxMana: 40, lastZone: 'City', gold: 7 }
  it('vida, maná, nivel, XP y zona', () => {
    const c = withLive(saved, readLiveState(state()))
    expect([c.level, c.experience, c.hp, c.maxHp, c.mana, c.maxMana, c.lastZone]).toEqual([4, 950, 80, 120, 30, 50, 'Golden Forest'])
    expect(c.xp.need).toBeGreaterThan(0)
    expect(c.gold, 'lo demás, lo guardado').toBe(7)
    expect(withLive(saved, null)).toBe(saved)
  })
})

describe('el marcador', () => {
  it('el pedido', () => {
    expect(markerSet(10.04, -20.06)).toEqual({ action: 'set', x: 10, z: -20.1 })
    expect(markerClear()).toEqual({ action: 'clear' })
  })
  it('tocar el mapa da el punto del mundo', () => {
    const map = { x0: -680, x1: -230, z0: -320, z1: 80 }
    const at = worldAt(map, 0.25, 0.5)
    expect(at).toEqual({ x: -567.5, z: -120 })
    const back = mapFraction(map, at.x, at.z)
    expect([back.fx, back.fz]).toEqual([0.25, 0.5])
    expect(worldAt(map, 1.2, 0.5)).toBeNull()
  })
  it('el mundo guardado del marcador es la escena (MapMarks.world_id)', () => {
    expect(normWorld('res://scenes/levels/world-00.tscn')).toBe('world-00')
    expect(readMarker({ x: 1, z: 2, world: 'res://scenes/levels/world-00.tscn' }).world).toBe('world-00')
    expect(readMarker({ x: 1, z: 2, world: 'res://scenes/levels/dungeon_cave.tscn' }).world).toBe('res://scenes/levels/dungeon_cave.tscn')
  })
})
