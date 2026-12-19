// El companion en vivo (fase 2): el juego y el celular se hablan por un canal privado de Supabase
// Realtime, companion:<user_id> (migración 0009 del repo del juego). El juego se anota con
// presencia {kind: 'game', char, name} y, mientras ve un celular, manda su estado ('state'): 2 por
// segundo si el celular tiene el mapa a la vista, cada 5 s si no. El celular se anota con
// {kind: 'phone', map} y pide el marcador ('marker'), que pone el juego con sus reglas.
// El lado del juego: scripts/network/CompanionLink.gd.
//
// Fase 4, el chat de la partida: el juego manda las líneas que ve ('chat' {v, run, full, lines})
// mientras hay un celular; el celular pide todo lo guardado ('sync') y escribe ('say' {id, text,
// to}), y el juego lo manda como si lo tipeara y contesta ('said' {id, ok, why}).
import { baseId, levelProgress, normWorld } from './companion'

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
    // La próxima pasada de Papá Noel (fase 4): {at: ms, secs} o null fuera de las fiestas.
    santa: readSanta(raw.santa),
    t: num(raw.t),
  }
}

const readSanta = (raw) => {
  const at = num(raw?.at)
  const secs = num(raw?.secs)
  return at === null || secs === null || secs <= 0 ? null : { at, secs }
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

// === Chat de la partida (fase 4) ===

/** La versión del chat que entiende esta web. */
export const CHAT_VERSION = 1
/** Las líneas que guarda el celular (el juego guarda 40 y manda las nuevas). */
export const CHAT_KEEP = 120
/** Como CoopNetwork.MAX_CHAT_LEN. */
export const MAX_SAY = 200
/** Sin respuesta del juego en este tiempo, no salió (el juego no reintenta). */
export const SAY_TIMEOUT_MS = 3000
/** Por qué no salió: los del juego (CompanionLink.SAY_*) y los del celular. */
export const SAY_REASONS = ['invalid', 'empty', 'command', 'rate', 'unavailable', 'timeout', 'offline']
export const GENERAL = 'g'
const WHISPER = 'w:'

const readLink = (l) => (l && typeof l === 'object' && text(l.id) ? { id: text(l.id), n: text(l.n) } : null)

/** Una línea del chat (CompanionLink.chat_line), validada; null si no sirve. */
export const readChatLine = (raw) => {
  if (!raw || typeof raw !== 'object') return null
  const id = num(raw.id)
  const ch = text(raw.ch)
  const body = text(raw.text)
  if (id === null || !body || !(ch === GENERAL || (ch.startsWith(WHISPER) && ch.length > WHISPER.length))) return null
  return {
    id,
    ch,
    from: text(raw.from),
    text: body,
    gm: raw.gm === true,
    mine: raw.mine === true,
    sys: raw.sys === true,
    links: list(raw.links, readLink, 3),
    t: num(raw.t),
  }
}

/** Lo que manda el juego ('chat'), validado; null si no sirve o es de una versión más nueva. */
export const readChat = (raw) => {
  if (!raw || typeof raw !== 'object') return null
  const v = num(raw.v)
  if (v === null || v > CHAT_VERSION) return null
  return { run: text(raw.run), full: raw.full === true, lines: list(raw.lines, readChatLine, 200) }
}

/**
 * Suma lo que llegó a lo que había. Otra corrida del juego (se cerró y se abrió) empieza de cero:
 * sus ids vuelven a 1. Sin repetir ids, en orden, las últimas CHAT_KEEP.
 */
export const mergeChat = (current, incoming) => {
  if (!incoming) return current
  const base = current && current.run === incoming.run ? current.lines : []
  const seen = new Set(base.map((l) => l.id))
  const lines = [...base, ...incoming.lines.filter((l) => !seen.has(l.id))]
    .sort((a, b) => a.id - b.id)
    .slice(-CHAT_KEEP)
  return { run: incoming.run, lines }
}

/** Con quién es un susurro ("w:Bruma" -> "Bruma"); "" en General. */
export const chatPartner = (ch) => (text(ch).startsWith(WHISPER) ? ch.slice(WHISPER.length) : '')

/** Las conversaciones de susurros, la más reciente primero. */
export const chatPartners = (lines) => {
  const last = new Map()
  for (const l of lines) {
    const who = chatPartner(l.ch)
    if (who) last.set(who, l.id)
  }
  return [...last.entries()].sort((a, b) => b[1] - a[1]).map(([who]) => who)
}

/** El texto como lo va a mandar el juego (CoopNetwork.sanitize_chat). */
export const cleanSay = (body) => text(body).replace(/[\r\n]/g, ' ').trim().slice(0, MAX_SAY)

/** Por qué no se puede mandar ('' = se puede): vacío o un comando (el celular no manda "/"). */
export const sayProblem = (body) => {
  const clean = cleanSay(body)
  if (!clean) return 'empty'
  return clean.startsWith('/') ? 'command' : ''
}

/** El pedido para el juego: a General (to null) o a un susurro. */
export const sayCommand = (id, body, to = '') => ({ id, text: cleanSay(body), to: text(to).trim() || null })

/** La respuesta del juego ('said'). */
export const readSaid = (raw) => {
  if (!raw || typeof raw !== 'object' || !text(raw.id)) return null
  const ok = raw.ok === true
  return { id: raw.id, ok, why: ok ? '' : SAY_REASONS.includes(raw.why) ? raw.why : 'invalid' }
}

/**
 * El texto partido en pedazos: los objetos enlazados viajan como "[Nombre en inglés]" con su id en
 * `links` (ChatLinks.gd); cada uno sale con el nombre del idioma de la web si se conoce.
 * [{text}] y [{item: id, text}].
 */
export const chatSegments = (body, links, game) => {
  const out = []
  let rest = text(body)
  for (const link of links || []) {
    const token = `[${link.n}]`
    const at = link.n ? rest.indexOf(token) : -1
    if (at < 0) continue
    if (at > 0) out.push({ text: rest.slice(0, at) })
    const local = game?.items?.[baseId(link.id)]?.n
    out.push({ item: link.id, text: `[${local || link.n}]` })
    rest = rest.slice(at + token.length)
  }
  if (rest) out.push({ text: rest })
  return out
}
