// El companion en vivo (fase 2): el juego y el celular se hablan por un canal privado de Supabase
// Realtime, companion:<user_id> (migración 0009 del repo del juego). El juego se anota con
// presencia {kind: 'game', char, name} y, mientras ve un celular, manda su estado ('state'): 2 por
// segundo si el celular tiene el mapa a la vista, cada 5 s si no. El celular se anota con
// {kind: 'phone', map} y pide el marcador ('marker'), que pone el juego con sus reglas.
// El lado del juego: scripts/network/CompanionLink.gd.
import { levelProgress, normWorld } from './companion'

export { normWorld }

export const CHANNEL_PREFIX = 'companion:'
/** La versión del estado que entiende esta web (uno más nuevo se ignora). */
export const STATE_VERSION = 1
/** Sin estado nuevo en este tiempo, deja de ser "en vivo" (el juego manda cada 5 s como mucho). */
export const FRESH_MS = 12000
/** Pings: rojo (enemigo), blanco (objeto), amarillo (lugar) y dorado (NPC), como MapMarks.COLORS. */
export const PING_COLORS = ['#f23d33', '#f7f5ed', '#ffcc33', '#f2c14e']

export const channelName = (userId) => `${CHANNEL_PREFIX}${userId}`

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const text = (v) => (typeof v === 'string' ? v : '')
const point = (p) => {
  if (!p || typeof p !== 'object') return null
  const x = num(p.x)
  const z = num(p.z)
  return x === null || z === null ? null : { x, z }
}
const list = (v, read, max = 16) => (Array.isArray(v) ? v.map(read).filter(Boolean).slice(0, max) : [])

/** El estado que manda el juego, validado; null si no sirve o es de una versión más nueva. */
export const readLiveState = (raw) => {
  if (!raw || typeof raw !== 'object') return null
  const v = num(raw.v)
  if (v === null || v > STATE_VERSION) return null
  const pos = point(raw)
  const marker = point(raw.marker)
  return {
    char: text(raw.char),
    name: text(raw.name),
    world: normWorld(raw.world),
    zone: text(raw.zone),
    pos,
    yaw: num(raw.yaw) ?? 0,
    hp: num(raw.hp),
    maxHp: num(raw.hpMax),
    mana: num(raw.mp),
    maxMana: num(raw.mpMax),
    level: num(raw.lvl),
    experience: num(raw.xp),
    dead: raw.dead === true,
    marker: marker && { ...marker, shared: raw.marker.shared === true },
    party: list(raw.party, (p) => { const at = point(p); return at && { ...at, n: text(p.n) } }),
    marks: list(raw.marks, (p) => { const at = point(p); return at && { ...at, n: text(p.n) } }),
    pings: list(raw.pings, (p) => {
      const at = point(p)
      const k = num(p?.k)
      return at && { ...at, k: k !== null && k >= 0 && k < PING_COLORS.length ? Math.trunc(k) : 2 }
    }, 8),
    t: num(raw.t),
  }
}

/** El juego en el canal (de la presencia de Realtime: {clave: [metas]}): {char, name} o null. */
export const gameInChannel = (presence) => {
  for (const metas of Object.values(presence || {})) {
    for (const m of Array.isArray(metas) ? metas : []) {
      if (m && m.kind === 'game') return { char: text(m.char), name: text(m.name) }
    }
  }
  return null
}

/** El estado sirve: llegó hace poco y es de este personaje. */
export const liveFor = (live, characterId, now) =>
  Boolean(live && live.at && now - live.at < FRESH_MS && live.char && live.char === characterId)

/** El personaje guardado con lo en vivo encima (vida, maná, nivel, XP, zona). */
export const withLive = (character, live) => {
  if (!character || !live) return character
  const level = live.level ?? character.level
  const experience = live.experience ?? character.experience
  return {
    ...character,
    level,
    experience,
    xp: levelProgress(level, experience),
    hp: live.hp ?? character.hp,
    maxHp: live.maxHp ?? character.maxHp,
    mana: live.mana ?? character.mana,
    maxMana: live.maxMana ?? character.maxMana,
    lastZone: live.zone || character.lastZone,
  }
}

/** El pedido del marcador para el juego. */
export const markerSet = (x, z) => ({ action: 'set', x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 })
export const markerClear = () => ({ action: 'clear' })

/** De una fracción del recorte del mapa (0..1) al punto del mundo (lo contrario de mapFraction). */
export const worldAt = (map, fx, fz) => {
  if (!(fx >= 0 && fx <= 1 && fz >= 0 && fz <= 1)) return null
  return { x: map.x0 + fx * (map.x1 - map.x0), z: map.z0 + fz * (map.z1 - map.z0) }
}
