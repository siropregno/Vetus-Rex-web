// Companion (/companion), fase 1: el personaje tal como lo guardó el juego en Supabase, solo para
// mirar. Las reglas salen del juego (siropregno/Vetus-Rex, staging 21b1eba3) y se citan al lado
// de cada una; si el juego las cambia, se cambian acá.
//
// Puro: sin React ni Supabase. Los datos del juego (objetos, criaturas, zonas...) vienen de
// public/companion-data/<idioma>.json, que arma scripts/companion_data.py.

export const MAX_LEVEL = 60
export const BAG_SIZE = 50 // PlayerInventory.INITIAL_INVENTORY_SIZE

// Las columnas que lee el companion (characters, ver supabase/migrations del juego).
export const CHARACTER_COLUMNS = [
  'id', 'player_name', 'level', 'experience', 'health', 'max_health', 'mana', 'max_mana', 'gold',
  'strength', 'vitality', 'dexterity', 'load_capacity', 'current_world', 'position_x', 'position_z',
  'inventory_data', 'progression_data', 'play_time_seconds', 'body_color', 'last_played', 'created_at',
].join(', ')

const num = (v, fallback = 0) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
const arr = (v) => (Array.isArray(v) ? v : [])
const str = (v) => (typeof v === 'string' ? v : '')

/** Un jsonb que puede venir como texto (los saves viejos lo guardaban así). */
export const parseJson = (v) => {
  if (typeof v !== 'string') return v
  try {
    return JSON.parse(v)
  } catch {
    return null
  }
}

// === NIVEL (Leveling.gd) ===

const mobXp = (level) => 15 + 5 * Math.max(1, level)
const killsForLevel = (level) => 4.8 + 0.2 * level * level
// Redondeo "al par" en los .5, como el juego (Leveling._round_half_even).
const roundHalfEven = (x) => {
  const f = Math.floor(x)
  if (Math.abs(x - f - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1
  return Math.round(x)
}

/** XP para pasar de `level` al siguiente (0 en el tope). */
export const xpToNext = (level) => {
  if (level < 1 || level >= MAX_LEVEL) return 0
  const raw = mobXp(level) * killsForLevel(level)
  return raw < 10000 ? roundHalfEven(raw / 10) * 10 : roundHalfEven(raw / 100) * 100
}

const totals = [0, 0]
for (let n = 1; n < MAX_LEVEL; n++) totals.push(totals[n] + xpToNext(n))

/** XP total para llegar a `level` (el juego guarda la XP acumulada, no la del nivel). */
export const totalXpForLevel = (level) => totals[Math.min(Math.max(Math.trunc(level), 0), MAX_LEVEL)]

/** Cuánto lleva del nivel actual: {into, need, ratio}; en el tope need = 0 y ratio = 1. */
export const levelProgress = (level, experience) => {
  const need = xpToNext(level)
  if (need === 0) return { into: 0, need: 0, ratio: 1 }
  const into = Math.min(Math.max(0, experience - totalXpForLevel(level)), need)
  return { into, need, ratio: into / need }
}

// === OBJETOS (ItemDatabase.gd) ===

// El botín y /makeitem le agregan un sufijo al id: long_sword_iron_r_1712345678.
const LOOT_SUFFIX = /^(.+)_[a-z]_\d+$/
const PLATE_TIERS = ['bronze', 'iron', 'steel']
const PLATE_PIECES = ['helmet', 'chestplate', 'gloves', 'leggings']

export const baseId = (id) => {
  const m = LOOT_SUFFIX.exec(str(id))
  return m ? m[1] : str(id)
}

/** Ids viejos con el nombre de ahora (bronze_helmet -> plate_helmet_bronze), como migrate_id. */
export const migrateId = (id) => {
  const s = str(id)
  const base = baseId(s)
  const parts = base.split('_')
  if (parts.length === 2 && PLATE_TIERS.includes(parts[0]) && PLATE_PIECES.includes(parts[1])) {
    return `plate_${parts[1]}_${parts[0]}${s.slice(base.length)}`
  }
  return s
}

// EquipableItem.EquipmentSlot, en el orden del enum (es la clave de equipped_items).
export const EQUIP_SLOTS = ['main', 'off', 'head', 'chest', 'legs', 'feet', 'ring1', 'ring2', 'neck', 'gloves', 'back']
// Los que el juego usa hoy, en el orden de la ventana de personaje.
export const SHOWN_SLOTS = ['head', 'chest', 'gloves', 'legs', 'main', 'off']

// ItemData.ItemType -> el tipo del JSON de datos (para lo que solo trae el dict guardado).
const ITEM_TYPES = ['consumable', 'weapon', 'armor', 'accessory', 'material', 'quest', 'other']

/**
 * Una entrada guardada (de la bolsa o de lo equipado) con lo que el companion necesita.
 * `entry`: el dict del juego o, en lo equipado, solo el id. `game`: el JSON de datos.
 */
export const readItem = (entry, game) => {
  const data = typeof entry === 'string' ? { id: entry } : obj(entry)
  const id = migrateId(data.id)
  const base = baseId(id)
  const def = game?.items?.[base] ?? null
  const loot = id !== base
  const type = def?.t ?? ITEM_TYPES[num(data.item_type, 6)] ?? 'other'
  const value = typeof data.value === 'number' ? data.value : def?.v ?? null
  return {
    id,
    base,
    def,
    known: !!def,
    name: def?.n ?? (str(data.name) || base),
    type,
    order: def?.o ?? 9,
    qty: Math.max(1, Math.trunc(num(data.quantity, 1))),
    rarity: typeof data.rarity === 'number' ? data.rarity : def?.r ?? 0,
    level: loot && data.level_requirement !== undefined ? num(data.level_requirement, 1) : def?.l ?? num(data.level_requirement, 1),
    value,
    mods: loot ? arr(data.stat_modifiers).filter((m) => m && typeof m.stat === 'string') : [],
    isEquipment: data.is_equipment === true || ['weapon', 'armor', 'accessory'].includes(type),
    obtainedAt: str(data._obtained_at),
  }
}

// === PESO (ItemWeight.gd) ===

const EQUIPMENT_WEIGHT = 2
const ITEM_WEIGHT = 1

/** Peso de una entrada de la bolsa: el equipo 2 kg la pieza, lo demás lo suyo por cantidad. */
export const itemWeight = (item) => {
  if (item.isEquipment) return EQUIPMENT_WEIGHT * item.qty
  const w = item.def?.w
  return (w > 0 ? w : ITEM_WEIGHT) * item.qty
}

/**
 * Lo que lleva encima, igual que el juego (ItemWeight.total_weight): la bolsa más 2 kg por cada
 * pieza puesta, de la base (guardada como su id) o de botín (guardada entera). Hasta staging
 * 21b1eba3 (PR #226 del juego) lo de la base puesto no pesaba.
 */
export const totalWeight = (bag, equipped) => {
  let grams = 0
  for (const item of bag) grams += Math.round(itemWeight(item) * 1000)
  grams += equipped.length * EQUIPMENT_WEIGHT * 1000
  return grams / 1000
}

/** Capacidad: la del personaje más 1 kg por punto de Fuerza (PlayerStatsManager.get_load_capacity). */
export const loadCapacity = (character, equipped) => {
  let strength = num(character.strength)
  for (const item of equipped) {
    for (const m of item.mods) if (m.stat === 'strength' && num(m.type) === 0) strength += num(m.value)
  }
  return num(character.load_capacity, 100) + strength
}

// === ORDENAR (InventoryFilter.gd) ===

export const CATEGORIES = ['all', 'equipment', 'consumable', 'material', 'quest', 'other']
export const SORTS = ['newest', 'name', 'rarity', 'weight', 'value', 'type']

export const categoryOf = (item) => {
  if (['weapon', 'armor', 'accessory'].includes(item.type)) return 'equipment'
  if (['consumable', 'material', 'quest'].includes(item.type)) return item.type
  return 'other'
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const sign = (n) => (n > 0 ? 1 : n < 0 ? -1 : 0)
const desc = (x, y) => (Math.abs(x - y) < 1e-6 ? 0 : x > y ? -1 : 1)
// TYPE_ORDER y equipment_slot; el juego desempata además por tipo de arma, que los datos no traen.
const typeRank = (item) => item.order * 10000 + Math.max(0, EQUIP_SLOTS.indexOf(item.def?.slot ?? '')) * 100

const SORT_KEYS = {
  newest: (a, b) => (a.obtainedAt > b.obtainedAt ? -1 : a.obtainedAt < b.obtainedAt ? 1 : 0),
  name: (a, b) => collator.compare(a.name, b.name),
  rarity: (a, b) => sign(b.rarity - a.rarity),
  weight: (a, b) => desc(itemWeight(a), itemWeight(b)),
  value: (a, b) => desc((a.value ?? 0) * a.qty, (b.value ?? 0) * b.qty),
  type: (a, b) => sign(typeRank(a) - typeRank(b)),
}

/** Filtra y ordena como la bolsa del juego; desempata por nombre y después por casillero. */
export const sortBag = (items, { category = 'all', query = '', sort = 'newest', reverse = false } = {}) => {
  const q = query.trim().toLowerCase()
  const cmp = SORT_KEYS[sort] ?? SORT_KEYS.newest
  return items
    .filter((it) => (category === 'all' || categoryOf(it) === category) && (!q || it.name.toLowerCase().includes(q)))
    .sort((a, b) => {
      const first = cmp(a, b)
      if (first !== 0) return reverse ? -first : first
      return collator.compare(a.name, b.name) || a.slot - b.slot
    })
}

// === EL PERSONAJE ===

/** El personaje guardado, con la bolsa y lo equipado leídos. */
export const readCharacter = (row, game) => {
  const inv = obj(parseJson(row.inventory_data))
  const prog = obj(parseJson(row.progression_data))
  const bag = arr(inv.items)
    .filter((e) => e && typeof e === 'object' && e.id)
    .map((e, i) => ({ ...readItem(e, game), slot: Number.isInteger(e._slot) && e._slot >= 0 ? e._slot : 1000 + i }))
  const equippedRaw = obj(inv.equipped_items)
  const equipped = {}
  for (const [key, entry] of Object.entries(equippedRaw)) {
    const slot = EQUIP_SLOTS[Number.parseInt(key, 10)]
    // Casillero libre: "", {} o null (ItemWeight.is_equipped_piece).
    const piece = typeof entry === 'string' ? entry : obj(entry).id ? entry : null
    if (slot && piece) equipped[slot] = readItem(piece, game)
  }
  const level = Math.max(1, Math.trunc(num(row.level, 1)))
  const experience = num(row.experience)
  const equippedList = Object.values(equipped)
  return {
    id: row.id,
    name: str(row.player_name),
    level,
    experience,
    xp: levelProgress(level, experience),
    hp: num(row.health),
    maxHp: num(row.max_health, 1),
    mana: num(row.mana),
    maxMana: num(row.max_mana, 1),
    gold: num(row.gold),
    attrs: {
      strength: num(row.strength),
      vitality: num(row.vitality),
      dexterity: num(row.dexterity),
      intelligence: num(obj(prog.attributes).intelligence),
      faith: num(obj(prog.attributes).faith),
    },
    attributePoints: num(prog.attribute_points),
    skillPoints: num(prog.skill_points),
    bag,
    bagSize: Math.max(BAG_SIZE, num(inv.max_size, BAG_SIZE), ...bag.map((b) => (b.slot < 1000 ? b.slot + 1 : 0))),
    equipped,
    weight: totalWeight(bag, equippedList),
    capacity: loadCapacity(row, equippedList),
    world: str(row.current_world) || 'world-00',
    pos: { x: num(row.position_x), z: num(row.position_z) },
    lastZone: str(prog.last_zone),
    visited: arr(prog.unlocked_areas).map(String),
    marker: readMarker(prog.map_marker),
    quests: readQuests(prog),
    bestiary: readBestiary(prog.bestiary),
    crafting: arr(prog.crafting_jobs).map(readJob).filter(Boolean),
    achievements: readAchievements(prog.achievements),
    skills: Object.fromEntries(Object.entries(obj(prog.skills)).map(([k, n]) => [k, Math.max(0, Math.trunc(num(n)))])),
    playTime: num(row.play_time_seconds),
    lastPlayed: str(row.last_played),
  }
}

/**
 * El mundo como lo guarda el personaje ("world-00"). El marcador guarda la escena
 * (MapMarks.world_id: "res://scenes/levels/world-00.tscn"), así que se lleva a lo mismo.
 */
export const normWorld = (w) => {
  const s = str(w)
  return s.includes('world-00') || s.includes('main-world') ? 'world-00' : s
}

/** El marcador de mapa guardado (MapMarks.marker_to_save) o null. */
export const readMarker = (raw) => {
  const m = obj(raw)
  if (typeof m.x !== 'number' || typeof m.z !== 'number') return null
  return { x: num(m.x), z: num(m.z), shared: m.shared === true, world: normWorld(m.world) || 'world-00' }
}

/** Misiones: las activas con su progreso ({id, progress, state}) y los ids terminados. */
export const readQuests = (prog) => ({
  current: arr(prog.current_quests)
    .filter((q) => q && typeof q.id === 'string')
    .map((q) => ({ id: q.id, state: q.state === 'ready' ? 'ready' : 'active', progress: arr(q.progress).map((n) => num(n)) })),
  done: arr(prog.completed_quests).map(String),
})

// === ATLAS (BestiaryProgress.gd) ===

export const ELITE_KILLS_TO_COMPLETE = 10

export const readBestiary = (raw) => {
  const b = obj(raw)
  const counts = (v) => Object.fromEntries(Object.entries(obj(v)).map(([k, n]) => [k, Math.max(0, Math.trunc(num(n)))]))
  return { kills: counts(b.kills), eliteKills: counts(b.elite_kills), gathered: arr(b.gathered).map(String) }
}

/** 'unknown' (0 muertes), 'found' o 'complete' (las muertes de su rango; ver KILLS_TO_COMPLETE). */
export const creatureState = (bestiary, id, creature) => {
  const n = bestiary.kills[id] ?? 0
  if (n <= 0) return 'unknown'
  return n >= (creature?.need ?? 25) ? 'complete' : 'found'
}

// === CRAFTEO (PlayerCrafting.gd: hora unix del servidor) ===

export const readJob = (raw) => {
  const j = obj(raw)
  if (!j.id || !j.recipe_id || !j.result_item_id) return null
  const started = num(j.started_at, NaN)
  const duration = num(j.duration, NaN)
  if (!Number.isFinite(started) || !Number.isFinite(duration)) return null
  return {
    id: str(j.id),
    station: str(j.station_id) === 'andren' || str(j.station_id) === 'personal' ? 'alchemy' : str(j.station_id),
    item: migrateId(j.result_item_id),
    qty: Math.max(1, Math.trunc(num(j.result_quantity, 1))),
    startsAt: started,
    endsAt: started + Math.max(0, duration),
  }
}

/** En qué anda un encargo a la hora `now` (segundos unix): esperando, fabricándose o listo. */
export const jobState = (job, now) => {
  if (now >= job.endsAt) return { state: 'ready', left: 0 }
  if (now < job.startsAt) return { state: 'queued', left: job.endsAt - now }
  return { state: 'crafting', left: job.endsAt - now }
}

// === MAPA ===

/** Punto del mundo -> fracción (0..1) del recorte del mapa; null si cae afuera. */
export const mapFraction = (map, x, z) => {
  const fx = (x - map.x0) / (map.x1 - map.x0)
  const fz = (z - map.z0) / (map.z1 - map.z0)
  if (!(fx >= 0 && fx <= 1 && fz >= 0 && fz <= 1)) return null
  return { fx, fz }
}

/** Metros entre dos puntos del mundo (solo x y z, como el marcador del juego). */
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

// === TEXTOS ===

/** "1h 05m", "4m 09s", "12s". */
export const formatDuration = (seconds) => {
  const s = Math.max(0, Math.ceil(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`
  if (m > 0) return `${m}m ${String(r).padStart(2, '0')}s`
  return `${r}s`
}

/** Kilos con los decimales que hagan falta, como el juego: 0.25, 1.25, 12.5, 12. */
export const formatKg = (kg, locale) =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(Math.round(kg * 1000) / 1000)

/** De dónde sale un objeto, en una frase ("Cae de Araña de fuego (élite)"). `t`: el de i18next. */
export const sourceText = (t, s) => {
  const elite = s.e ? ` ${t('companion.src.elite')}` : ''
  switch (s.k) {
    case 'drop': return s.q ? t('companion.src.dropQuest', { name: s.n, quest: s.qn }) + elite : t('companion.src.drop', { name: s.n }) + elite
    case 'equipment': return t('companion.src.equipment', { name: s.n }) + elite
    case 'shop': return t('companion.src.shop', { name: s.n, price: s.p })
    case 'craft': return t('companion.src.craft', { name: s.n })
    case 'quest': return t(s.ch ? 'companion.src.questChoice' : 'companion.src.quest', { name: s.n })
    case 'gather': return t('companion.src.gather', { name: s.n })
    case 'salvage': return t('companion.src.salvage', { name: s.n })
    case 'start': return t('companion.src.start')
    default: return s.k
  }
}

// === LOGROS (AchievementProgress.gd, AchievementRewards.gd; fase 4) ===

/** Lo guardado: {done: {id: hora unix (0 = no se sabe)}, claimed: [puntos], title: id}. */
export const readAchievements = (raw) => {
  const a = obj(raw)
  const done = {}
  for (const [id, when] of Object.entries(obj(a.done))) {
    if (typeof when === 'number' && Number.isFinite(when)) done[id] = Math.max(0, Math.trunc(when))
  }
  const claimed = [...new Set(arr(a.claimed).filter((p) => typeof p === 'number' && p > 0).map(Math.trunc))].sort((x, y) => x - y)
  return { done, claimed, title: str(a.title).trim() }
}

/** Cuántas de las cuatro piezas de armadura son del mismo metal, en el que más tiene (best_set). */
export const bestSet = (equipped, metals) => {
  const count = {}
  for (const slot of ['head', 'chest', 'legs', 'gloves']) {
    const metal = metals?.[equipped[slot]?.base]
    if (metal) count[metal] = (count[metal] ?? 0) + 1
  }
  return Math.max(0, ...Object.values(count))
}

/**
 * {have, need} de un logro, como AchievementProgress.progress_of: lo conseguido se ve completo
 * aunque después cambie. Fabricar no queda anotado: cuenta cuando pasa (en el juego).
 */
export const achievementProgress = (entry, character) => {
  const need = Math.max(1, Math.trunc(num(entry.max, 1)))
  if (character.achievements.done[entry.id] !== undefined) return { have: need, need }
  const kills = character.bestiary.kills
  let have = 0
  switch (entry.k) {
    case 'level': have = character.level; break
    case 'quest': have = character.quests.done.length; break
    case 'creature': have = (kills[entry.of] ?? 0) >= 1 ? 1 : 0; break
    case 'zone':
      have = arr(entry.c).filter((id) => (kills[id] ?? 0) >= 1).length
        + arr(entry.m).filter((id) => character.bestiary.gathered.includes(id)).length
      break
    case 'set': have = bestSet(character.equipped, entry.metals); break
    case 'skill': have = Math.max(0, ...Object.values(character.skills ?? {})); break
    default: have = 0
  }
  return { have: Math.min(Math.max(0, have), need), need }
}

/** Los puntos: la suma de los logros conseguidos (los que hoy existen). */
export const achievementPoints = (list, achievements) =>
  arr(list).reduce((sum, e) => sum + (achievements.done[e.id] !== undefined ? num(e.p) : 0), 0)

/** Un escalón de la barra: 'claimed' (cobrado), 'ready' (alcanzado, se cobra en el juego) o 'locked'. */
export const tierState = (tier, points, achievements) => {
  if (achievements.claimed.includes(tier.p)) return 'claimed'
  return points >= tier.p ? 'ready' : 'locked'
}

// === EVENTOS (fase 4; SantaFlyby.in_season) ===

const monthDay = (md) => num(arr(md)[0]) * 100 + num(arr(md)[1])

/** Si la fecha (local) cae en la temporada del evento; la ventana puede cruzar el año. */
export const inSeason = (event, date) => {
  const day = (date.getMonth() + 1) * 100 + date.getDate()
  const from = monthDay(event.from)
  const to = monthDay(event.to)
  return from <= to ? day >= from && day <= to : day >= from || day <= to
}

/** El día en que vuelve a empezar (después de `date`). */
export const nextSeasonStart = (event, date) => {
  const [m, d] = arr(event.from).map((n) => num(n))
  const start = new Date(date.getFullYear(), m - 1, d)
  if (start <= date) start.setFullYear(start.getFullYear() + 1)
  return start
}
