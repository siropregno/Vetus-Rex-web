import { describe, it, expect } from 'vitest'
import {
  xpToNext,
  totalXpForLevel,
  levelProgress,
  baseId,
  migrateId,
  readItem,
  readCharacter,
  readMarker,
  sortBag,
  totalWeight,
  creatureState,
  readJob,
  jobState,
  mapFraction,
  formatDuration,
  formatKg,
  parseJson,
  readAchievements,
  achievementProgress,
  achievementPoints,
  bestSet,
  tierState,
  inSeason,
  nextSeasonStart,
} from './companion'
import game from '../../public/companion-data/es.json'
import gameEn from '../../public/companion-data/en.json'
import en from '../i18n/en.json'
import es from '../i18n/es.json'
import de from '../i18n/de.json'

// Un personaje como lo guarda el juego (CloudSaveSystem.player_save_data_to_cloud).
const row = (over = {}) => ({
  id: 'c1',
  player_name: 'Aldric',
  level: 7,
  experience: totalXpForLevel(7) + 365,
  health: 236,
  max_health: 300,
  mana: 74,
  max_mana: 120,
  gold: 1284,
  strength: 12,
  vitality: 9,
  dexterity: 6,
  load_capacity: 100,
  current_world: 'world-00',
  position_x: -524.5,
  position_z: -35.5,
  inventory_data: {
    items: [
      { id: 'spider_silk', quantity: 7, _slot: 0, _obtained_at: '2026-12-10T10:00:00' },
      { id: 'regeneration_potion', quantity: 3, _slot: 4, _obtained_at: '2026-12-12T10:00:00' },
      { id: 'bronze_helmet', quantity: 1, _slot: 2, is_equipment: true, _obtained_at: '2026-12-11T10:00:00' },
      {
        id: 'long_sword_iron_r_1765400000', name: 'Long Sword (Iron)', quantity: 1, _slot: 9, is_equipment: true,
        rarity: 2, level_requirement: 6, item_type: 1, value: 140, stat_modifiers: [{ stat: 'damage', type: 0, value: 4 }],
      },
    ],
    equipped_items: {
      0: 'broad_sword_iron',
      3: { id: 'plate_chestplate_iron_r_1', name: 'Plate Chestplate', item_type: 2, rarity: 1, stat_modifiers: [{ stat: 'strength', type: 0, value: 2 }] },
    },
    max_size: 50,
  },
  progression_data: {
    attributes: { intelligence: 3, faith: 1 },
    attribute_points: 3,
    last_zone: 'Dock House',
    map_marker: { x: -447.7, y: 10, z: -64, shared: true, world: 'world-00' },
    current_quests: [{ id: 'quest_aranas_01', progress: [3], state: 'active' }],
    completed_quests: ['quest_flores_01'],
    bestiary: { kills: { tiny_forest_spider: 42, medium_forest_spider: 18 }, gathered: ['craft_flower'] },
    crafting_jobs: [
      { id: 'j1', station_id: 'andren', recipe_id: 'regeneration_potion', result_item_id: 'regeneration_potion', result_quantity: 1, started_at: 1000, duration: 30 },
      { id: 'roto', station_id: 'alchemy' },
    ],
    achievements: { done: { first_blood: 1765400000, golden_forest: 1765500000 }, claimed: [], title: '' },
  },
  play_time_seconds: 7260,
  last_played: '2026-12-16T21:00:00Z',
  ...over,
})

describe('nivel (Leveling.gd)', () => {
  it('pide la misma XP que el juego', () => {
    expect(xpToNext(1)).toBe(100)
    expect(xpToNext(7)).toBe(730)
    // El nivel 47 es el único que cambia con el redondeo al par: 111.650 -> 111.600.
    expect(xpToNext(47)).toBe(111600)
    expect(xpToNext(60)).toBe(0)
  })

  it('acumula los 3.390.490 de la propuesta al llegar al 60', () => {
    expect(totalXpForLevel(1)).toBe(0)
    expect(totalXpForLevel(2)).toBe(100)
    expect(totalXpForLevel(60)).toBe(3390490)
  })

  it('cuenta la XP del nivel actual sobre la acumulada', () => {
    expect(levelProgress(7, totalXpForLevel(7) + 365)).toEqual({ into: 365, need: 730, ratio: 0.5 })
    expect(levelProgress(7, 0).into).toBe(0)
    expect(levelProgress(60, 5e6)).toEqual({ into: 0, need: 0, ratio: 1 })
  })
})

describe('objetos', () => {
  it('saca el sufijo del botín y pasa los ids viejos de las placas', () => {
    expect(baseId('long_sword_iron_r_1765400000')).toBe('long_sword_iron')
    expect(baseId('spider_silk')).toBe('spider_silk')
    expect(migrateId('bronze_helmet')).toBe('plate_helmet_bronze')
    expect(migrateId('iron_gloves_l_12')).toBe('plate_gloves_iron_l_12')
    expect(migrateId('broad_sword_iron')).toBe('broad_sword_iron')
  })

  it('lee lo equipado como texto y el botín como dict', () => {
    const sword = readItem('broad_sword_iron', game)
    expect(sword).toMatchObject({ known: true, type: 'weapon', level: 7, mods: [] })
    const loot = readItem({ id: 'long_sword_iron_r_1', rarity: 2, level_requirement: 6, stat_modifiers: [{ stat: 'damage', type: 0, value: 4 }] }, game)
    expect(loot).toMatchObject({ base: 'long_sword_iron', name: game.items.long_sword_iron.n, rarity: 2, level: 6 })
    expect(loot.mods).toHaveLength(1)
    // Un objeto que ya no está en la base se muestra con lo que trae guardado.
    expect(readItem({ id: 'old_thing', name: 'Old Thing', item_type: 4 }, game)).toMatchObject({ known: false, name: 'Old Thing', type: 'material' })
  })
})

describe('personaje', () => {
  it('lee el guardado del juego', () => {
    const c = readCharacter(row(), game)
    expect(c.xp).toEqual({ into: 365, need: 730, ratio: 0.5 })
    expect(c.attrs).toEqual({ strength: 12, vitality: 9, dexterity: 6, intelligence: 3, faith: 1 })
    expect(c.bag.map((b) => [b.slot, b.base])).toEqual([
      [0, 'spider_silk'], [4, 'regeneration_potion'], [2, 'plate_helmet_bronze'], [9, 'long_sword_iron'],
    ])
    expect(c.bagSize).toBe(50)
    expect(Object.keys(c.equipped).sort()).toEqual(['chest', 'main'])
    expect(c.marker).toEqual({ x: -447.7, z: -64, shared: true, world: 'world-00' })
    expect(c.quests.current[0]).toEqual({ id: 'quest_aranas_01', state: 'active', progress: [3] })
    expect(c.crafting).toHaveLength(1)
    expect(c.crafting[0].station).toBe('alchemy')
    expect(Object.keys(c.achievements.done)).toHaveLength(2)
  })

  it('pesa como el juego: 2 kg cada pieza puesta, de la base o de botín (ItemWeight.total_weight)', () => {
    const c = readCharacter(row(), game)
    // Bolsa: 7 sedas + 3 pociones + yelmo 2 + espada de botín 2. Puesto: espada de la base 2 + pechera de botín 2.
    const w = 7 * game.items.spider_silk.w + 3 * game.items.regeneration_potion.w
    expect(c.weight).toBeCloseTo(w + 2 + 2 + 2 + 2, 6)
    // La misma espada pesa lo mismo en la bolsa que puesta.
    const sword = readItem('broad_sword_iron', game)
    expect(totalWeight([], [sword])).toBe(totalWeight([sword], []))
    // Los casilleros libres no son piezas.
    const empty = readCharacter(row({ inventory_data: { items: [], equipped_items: { 0: '', 2: {}, 3: null } } }), game)
    expect(empty.equipped).toEqual({})
    expect(empty.weight).toBe(0)
    // Capacidad: la del personaje + la Fuerza + la Fuerza del botín equipado.
    expect(c.capacity).toBe(100 + 12 + 2)
  })

  it('aguanta un guardado vacío, roto o como texto', () => {
    const c = readCharacter({ id: 'x', inventory_data: 'no es json', progression_data: null }, game)
    expect(c.bag).toEqual([])
    expect(c.level).toBe(1)
    expect(c.marker).toBeNull()
    expect(parseJson('{"a":1}')).toEqual({ a: 1 })
    const fromText = readCharacter(row({ inventory_data: JSON.stringify(row().inventory_data) }), game)
    expect(fromText.bag).toHaveLength(4)
  })

  it('no inventa un marcador sin coordenadas', () => {
    expect(readMarker({ x: null, z: 3 })).toBeNull()
    expect(readMarker(undefined)).toBeNull()
  })
})

describe('ordenar (InventoryFilter.gd)', () => {
  const bag = readCharacter(row(), game).bag
  const ids = (list) => list.map((b) => b.base)

  it('lo más nuevo primero por defecto', () => {
    expect(ids(sortBag(bag))).toEqual(['regeneration_potion', 'plate_helmet_bronze', 'spider_silk', 'long_sword_iron'])
  })

  it('rareza de mayor a menor, empates por nombre; invertir da vuelta solo el criterio', () => {
    expect(sortBag(bag, { sort: 'rarity' })[0].base).toBe('long_sword_iron')
    expect(sortBag(bag, { sort: 'rarity', reverse: true }).at(-1).base).toBe('long_sword_iron')
  })

  it('peso y valor cuentan la pila entera', () => {
    expect(sortBag(bag, { sort: 'weight' }).slice(0, 2).map((b) => b.base).sort()).toEqual(['long_sword_iron', 'plate_helmet_bronze'])
    expect(sortBag(bag, { sort: 'value' })[0].base).toBe('long_sword_iron')
  })

  it('filtra por categoría y por nombre', () => {
    expect(ids(sortBag(bag, { category: 'equipment', sort: 'name' })).sort()).toEqual(['long_sword_iron', 'plate_helmet_bronze'])
    expect(ids(sortBag(bag, { category: 'consumable' }))).toEqual(['regeneration_potion'])
    expect(ids(sortBag(bag, { query: game.items.spider_silk.n.slice(0, 4).toUpperCase() }))).toContain('spider_silk')
  })
})

describe('atlas, crafteo y mapa', () => {
  it('descubre con una muerte y completa con las de su rango', () => {
    const b = readCharacter(row(), game).bestiary
    expect(creatureState(b, 'tiny_forest_spider', game.creatures.tiny_forest_spider)).toBe('complete')
    expect(creatureState(b, 'medium_forest_spider', game.creatures.medium_forest_spider)).toBe('found')
    expect(creatureState(b, 'spider_matriarch', game.creatures.spider_matriarch)).toBe('unknown')
    expect(game.creatures.spider_matriarch.need).toBe(10)
  })

  it('sigue la cola de la mesa con la hora del servidor', () => {
    const job = readJob({ id: 'j', station_id: 'smithing', recipe_id: 'r', result_item_id: 'iron_helmet', result_quantity: 2, started_at: 100, duration: 60 })
    expect(job.item).toBe('plate_helmet_iron')
    expect(jobState(job, 50)).toEqual({ state: 'queued', left: 110 })
    expect(jobState(job, 130)).toEqual({ state: 'crafting', left: 30 })
    expect(jobState(job, 160)).toEqual({ state: 'ready', left: 0 })
    expect(readJob({ id: 'j' })).toBeNull()
  })

  it('ubica los puntos del mundo en el recorte del mapa', () => {
    expect(mapFraction(game.map, game.map.x0, game.map.z0)).toEqual({ fx: 0, fz: 0 })
    expect(mapFraction(game.map, 437, -416)).toBeNull() // el Pueblo de nieve queda afuera
    const nivo = game.npcs.nivo
    const f = mapFraction(game.map, nivo.x, nivo.z)
    expect(f.fx).toBeGreaterThan(0)
    expect(f.fz).toBeLessThan(1)
  })

  it('escribe tiempos y kilos como el juego', () => {
    expect(formatDuration(3900)).toBe('1h 05m')
    expect(formatDuration(249)).toBe('4m 09s')
    expect(formatDuration(0.2)).toBe('1s')
    expect(formatKg(12.5, 'en')).toBe('12.5')
    expect(formatKg(0.25, 'es')).toBe('0,25')
  })
})

describe('datos y textos', () => {
  it('es y en traen los mismos objetos, criaturas y zonas', () => {
    expect(Object.keys(gameEn.items).sort()).toEqual(Object.keys(game.items).sort())
    expect(Object.keys(gameEn.creatures).sort()).toEqual(Object.keys(game.creatures).sort())
    expect(gameEn.zones.map((z) => z.key)).toEqual(game.zones.map((z) => z.key))
    for (const [id, at] of Object.entries(game.ico.at)) {
      expect(game.items[id], id).toBeDefined()
      expect(at[1]).toBeLessThan(game.ico.rows)
    }
  })

  it('conoce toda la base del juego, también lo que no se consigue jugando', () => {
    // Exportado con --todos: lo que dio un /give o quedó de otra versión también tiene ficha.
    for (const id of ['training_bow', 'old_king_blade', 'storm_hand_spear', 'silver_sun_shield', 'crusader_chestplate', 'broad_sword']) {
      expect(game.items[id], id).toBeDefined()
    }
    // Cada ícono de la hoja es de un objeto, y las imágenes llevan su versión para la caché.
    for (const id of Object.keys(game.ico.at)) expect(game.items[id], id).toBeDefined()
    expect(game.ico.f).toMatch(/^[0-9a-f]{10}$/)
    expect(game.map.f).toMatch(/^[0-9a-f]{10}$/)
  })

  it('los tres idiomas tienen las mismas claves del companion', () => {
    const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]))
    const esKeys = keys(es.companion).sort()
    expect(esKeys.length).toBeGreaterThan(50)
    expect(keys(en.companion).sort()).toEqual(esKeys)
    expect(keys(de.companion).sort()).toEqual(esKeys)
  })
})

describe('logros (fase 4)', () => {
  const byId = (id) => game.ach.list.find((e) => e.id === id)

  it('vienen del juego, en los dos idiomas', () => {
    expect(game.ach.list.map((e) => e.id)).toEqual(gameEn.ach.list.map((e) => e.id))
    expect(game.ach.groups.map((g) => g.id)).toEqual(['Exploration', 'Adventure', 'Combat', 'Craftsmanship'])
    expect(game.ach.tiers[0]).toEqual({ p: 25, gold: 30, it: [{ i: 'regeneration_potion', q: 2 }] })
    for (const e of game.ach.list) expect(e.g, e.id).toBeTruthy()
    for (const t of game.ach.tiers) for (const it of t.it) expect(game.items[it.i], it.i).toBeDefined()
    expect(byId('first_quest').n).not.toBe(gameEn.ach.list.find((e) => e.id === 'first_quest').n)
  })

  it('lo guardado se lee como el juego (AchievementProgress.from_save)', () => {
    expect(readAchievements({ done: { a: 1765400000.5, b: -3, c: 'x' }, claimed: [50, 25, 25, 0, 'x'], title: ' a ' }))
      .toEqual({ done: { a: 1765400000, b: 0 }, claimed: [25, 50], title: 'a' })
    expect(readAchievements(null)).toEqual({ done: {}, claimed: [], title: '' })
  })

  it('el progreso de cada uno, desde el personaje guardado', () => {
    const c = readCharacter(row({ progression_data: {
      ...row().progression_data,
      achievements: { done: { matriarch: 0 }, claimed: [], title: '' },
      skills: { slash: 2, heal: 1 },
      bestiary: { kills: { tiny_forest_spider: 3 }, gathered: ['craft_flower'] },
    } }), game)
    expect(achievementProgress(byId('level_10'), c)).toEqual({ have: 7, need: 10 })
    expect(achievementProgress(byId('level_5'), c)).toEqual({ have: 5, need: 5 })
    expect(achievementProgress(byId('first_quest'), c)).toEqual({ have: 1, need: 1 })
    expect(achievementProgress(byId('matriarch'), c)).toEqual({ have: 1, need: 1 })
    expect(achievementProgress(byId('skill_max'), c)).toEqual({ have: 2, need: 3 })
    const road = byId('zone_dock_road')
    expect(achievementProgress(road, c)).toEqual({ have: 2, need: road.max })
    expect(achievementProgress(byId('first_craft'), c)).toEqual({ have: 0, need: 1 })
  })

  it('armadura completa: las cuatro piezas del mismo metal', () => {
    const metals = byId('full_set').metals
    const eq = (ids) => Object.fromEntries(Object.entries(ids).map(([slot, id]) => [slot, { base: id }]))
    expect(bestSet(eq({ head: 'plate_helmet_bronze', chest: 'plate_chestplate_bronze', legs: 'plate_leggings_iron' }), metals)).toBe(2)
    expect(bestSet(eq({ head: 'plate_helmet_steel', chest: 'plate_chestplate_steel', legs: 'plate_leggings_steel', gloves: 'plate_gloves_steel', main: 'broad_sword_iron' }), metals)).toBe(4)
    expect(bestSet({}, metals)).toBe(0)
  })

  it('puntos y escalones', () => {
    const mine = { done: { level_10: 1, first_quest: 0, nada: 1 }, claimed: [25], title: '' }
    const points = achievementPoints(game.ach.list, mine)
    expect(points).toBe(byId('level_10').p + byId('first_quest').p)
    expect(tierState({ p: 25 }, points, mine)).toBe('claimed')
    expect(tierState({ p: 25 }, points, { ...mine, claimed: [] })).toBe('ready')
    expect(tierState({ p: 500 }, points, mine)).toBe('locked')
  })
})

describe('eventos (fase 4)', () => {
  // Con las fechas de Papá Noel, que cruzan el año. No sale de los datos: el juego lo sacó el
  // 2026-12-27 y la lista de eventos puede venir vacía.
  const santa = () => ({ id: 'santa', n: 'Papá Noel', from: [12, 1], to: [1, 6], every: [8, 12] })

  it('los del juego, si hay, traen nombre y fechas', () => {
    expect(Array.isArray(game.events)).toBe(true)
    for (const ev of game.events) {
      expect(ev.n).toBeTruthy()
      expect(ev.from).toHaveLength(2)
      expect(ev.to).toHaveLength(2)
    }
  })

  it('en fecha: del 1 de diciembre al 6 de enero', () => {
    expect(inSeason(santa(), new Date(2026, 11, 1))).toBe(true)
    expect(inSeason(santa(), new Date(2027, 0, 6))).toBe(true)
    expect(inSeason(santa(), new Date(2027, 0, 7))).toBe(false)
    expect(inSeason(santa(), new Date(2026, 10, 30))).toBe(false)
    expect(inSeason({ from: [3, 1], to: [3, 10] }, new Date(2026, 2, 5))).toBe(true)
  })

  it('cuándo vuelve', () => {
    expect(nextSeasonStart(santa(), new Date(2027, 0, 20))).toEqual(new Date(2027, 11, 1))
    expect(nextSeasonStart(santa(), new Date(2026, 6, 1))).toEqual(new Date(2026, 11, 1))
  })
})
