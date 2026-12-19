import { describe, expect, it } from 'vitest'
import {
  channelName, readLiveState, gameInChannel, liveFor, withLive, markerSet, markerClear, worldAt,
  normWorld, FRESH_MS, STATE_VERSION,
  readChat, readChatLine, mergeChat, chatPartner, chatPartners, cleanSay, sayProblem, sayCommand, readSaid, chatSegments,
  CHAT_KEEP, CHAT_VERSION, MAX_SAY, GENERAL,
} from './companionLive'
import game from '../../public/companion-data/es.json'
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

// === Fase 4: el chat de la partida y Papá Noel ===

// Como CompanionLink.chat_line.
const line = (over = {}) => ({ id: 1, ch: 'g', from: 'Aria', text: 'hola', gm: false, mine: false, sys: false, links: [], t: 1766000000000, ...over })

describe('el chat de la partida', () => {
  it('se lee y se valida', () => {
    expect(readChatLine(line())).toEqual(line())
    expect(readChatLine(line({ ch: 'w:Bruma', links: [{ id: 'spider_silk', n: 'Spider Silk' }, 'basura', { n: 'sin id' }] })).links)
      .toEqual([{ id: 'spider_silk', n: 'Spider Silk' }])
    for (const bad of [null, 'x', line({ id: 'uno' }), line({ ch: 'party' }), line({ ch: 'w:' }), line({ text: '' })]) {
      expect(readChatLine(bad)).toBeNull()
    }
    const c = readChat({ v: CHAT_VERSION, run: 'ab12', full: true, lines: [line(), { roto: true }] })
    expect(c).toEqual({ run: 'ab12', full: true, lines: [line()] })
    expect(readChat({ v: CHAT_VERSION + 1, run: 'x', lines: [] })).toBeNull()
    expect(readChat({ run: 'x', lines: [] })).toBeNull()
  })

  it('suma lo nuevo sin repetir y empieza de cero con otra corrida del juego', () => {
    let c = mergeChat(null, { run: 'r1', full: true, lines: [line({ id: 1 }), line({ id: 2 })] })
    c = mergeChat(c, { run: 'r1', full: false, lines: [line({ id: 2 }), line({ id: 3 })] })
    expect(c.lines.map((l) => l.id)).toEqual([1, 2, 3])
    c = mergeChat(c, { run: 'r1', full: true, lines: [line({ id: 3 })] })
    expect(c.lines.map((l) => l.id)).toEqual([1, 2, 3])
    c = mergeChat(c, { run: 'r2', full: true, lines: [line({ id: 1, text: 'otra' })] })
    expect(c).toEqual({ run: 'r2', lines: [line({ id: 1, text: 'otra' })] })
    const many = Array.from({ length: CHAT_KEEP + 10 }, (_, i) => line({ id: i + 1 }))
    expect(mergeChat(null, { run: 'r', lines: many }).lines).toHaveLength(CHAT_KEEP)
    expect(mergeChat(c, null)).toBe(c)
  })

  it('las conversaciones de susurros, la más reciente primero', () => {
    expect(chatPartner('w:Bruma')).toBe('Bruma')
    expect(chatPartner(GENERAL)).toBe('')
    expect(chatPartners([line({ id: 1, ch: 'w:Bruma' }), line({ id: 2, ch: 'w:Kael' }), line({ id: 3 }), line({ id: 4, ch: 'w:Bruma', mine: true })]))
      .toEqual(['Bruma', 'Kael'])
  })

  it('lo que escribe el celular, como lo va a mandar el juego', () => {
    expect(cleanSay('  hola\nmundo  ')).toBe('hola mundo')
    expect(cleanSay('x'.repeat(300))).toHaveLength(MAX_SAY)
    expect([sayProblem(' '), sayProblem('/kill'), sayProblem('hola')]).toEqual(['empty', 'command', ''])
    expect(sayCommand('a1', ' hola ', '')).toEqual({ id: 'a1', text: 'hola', to: null })
    expect(sayCommand('a2', 'voy', ' Bruma ')).toEqual({ id: 'a2', text: 'voy', to: 'Bruma' })
    expect(readSaid({ id: 'a1', ok: true, why: '' })).toEqual({ id: 'a1', ok: true, why: '' })
    expect(readSaid({ id: 'a1', ok: false, why: 'rate' })).toEqual({ id: 'a1', ok: false, why: 'rate' })
    expect(readSaid({ id: 'a1', ok: false, why: 'raro' }).why).toBe('invalid')
    expect(readSaid({ ok: true })).toBeNull()
  })

  it('los objetos enlazados salen con el nombre del idioma de la web', () => {
    const parts = chatSegments('vendo [Spider Silk] barata', [{ id: 'spider_silk', n: 'Spider Silk' }], game)
    expect(parts).toEqual([{ text: 'vendo ' }, { item: 'spider_silk', text: `[${game.items.spider_silk.n}]` }, { text: ' barata' }])
    expect(chatSegments('[Algo]', [{ id: 'nadie_r_12', n: 'Algo' }], game)).toEqual([{ item: 'nadie_r_12', text: '[Algo]' }])
    expect(chatSegments('sin enlaces', [{ id: 'x', n: 'Otro' }], game)).toEqual([{ text: 'sin enlaces' }])
  })
})

describe('Papá Noel en el estado', () => {
  it('la próxima pasada o null', () => {
    expect(readLiveState(state({ santa: { at: 1766000000000, secs: 32 } })).santa).toEqual({ at: 1766000000000, secs: 32 })
    expect(readLiveState(state({ santa: null })).santa).toBeNull()
    expect(readLiveState(state()).santa).toBeNull()
    expect(readLiveState(state({ santa: { at: 'pronto', secs: 32 } })).santa).toBeNull()
  })
})
