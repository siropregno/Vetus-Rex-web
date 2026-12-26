// Datos de mentira para abrir todas las páginas de la web, con sesión y sin ella (scripts/check_ui.mjs).
// Nada sale a Supabase: cada pedido se contesta desde acá.
import { AGREEMENT_VERSION } from '../src/lib/agreement.js'

export const ME = '00000000-0000-4000-8000-000000000001'
const at = (days) => new Date(Date.UTC(2026, 11, 20 - days, 15, 30)).toISOString()
const person = (username, role = 'user') => ({ username, role, avatar_url: null })
const aria = person('aria'), brom = person('brom', 'moderator'), siro = person('siro', 'admin')

const profile = { id: ME, username: 'siro', avatar_url: null, role: 'admin' }
const news = [
  ['update', 'Nuevo playtest'], ['patch', 'Parche 0.4: duelos y herrería'], ['event', 'Torneo de invierno'],
  ['announcement', 'Cambio de horario del servidor'], ['community', 'Capturas de la comunidad'],
].map(([tag, title], i) => ({
  id: `n${i + 1}`, tag, title, language: 'es', author_id: ME, profiles: siro, created_at: at(i), updated_at: at(i), cover_image_url: null,
  content: '<h2>Combate</h2><p>El daño de las arañas del bosque bajó un poco. <a href="#">Leer más</a></p><ul><li>Duelos</li><li>Herrería</li></ul><blockquote>Gracias a todos.</blockquote><p>Un párrafo más largo para ver cómo corta el renglón en una pantalla chica, sin salirse de la ventana.</p>',
}))
const posts = [
  ['general', 'Busco grupo para la cueva'], ['bugs', 'La puerta del molino no abre'], ['suggestions', 'Más recetas de cocina'], ['general', 'UnTituloLarguisimoSinEspaciosParaVerQueNoRompaElAnchoDeLaTarjetaDelForo'],
].map(([category, title], i) => ({
  id: `p${i + 1}`, category, title, author_id: i ? `u${i}` : ME, profiles: [siro, aria, brom, aria][i], created_at: at(i), updated_at: at(i), is_pinned: i === 0, is_locked: false,
  image_url: null, content: 'Salimos a las ocho desde la ciudad. Traigan pociones.', forum_comments: [{ count: i * 3 }],
}))
const comments = [aria, brom, siro].map((p, i) => ({ id: `c${i + 1}`, post_id: 'p1', author_id: i === 2 ? ME : `u${i}`, parent_id: i === 1 ? 'c1' : null, content: ['Voy con mi arquero.', 'Yo también.', 'Nos vemos ahí.'][i], created_at: at(3 - i), updated_at: at(3 - i), profiles: p }))
const items = [['bronze_helmet', 1], ['regeneration_potion', 12], ['spider_silk', 40], ['long_sword_iron', 1], ['iron_ore', 25]]
const characters = [['Ghesko', 60, 223951], ['Yalo', 11, 149952]].map(([player_name, level, gold], i) => ({
  id: `h${i + 1}`, user_id: ME, player_name, level, gold, experience: 4200, health: 310, max_health: 400, mana: 90, max_mana: 120, strength: 14, vitality: 12,
  current_world: 'world', body_color: '#c69a7a', created_at: at(90), last_played: at(1), updated_at: at(1), character_data: {}, progression_data: {},
  inventory_data: { items: items.map(([id, quantity], n) => ({ id, quantity, _slot: n, is_equipment: quantity === 1, _obtained_at: at(n) })), equipped_items: {} },
}))
const tickets = [['bug', 'open', 'high', 'No puedo entrar'], ['account', 'in_progress', 'medium', 'Cambiar mi email'], ['other', 'resolved', 'low', 'Gracias']].map(([tag, status, priority, subject], i) => ({
  id: `t${i + 1}`, user_id: ME, tag, status, priority, subject, content: 'Me saca al elegir el personaje.', created_at: at(i + 2), updated_at: at(i), profiles: aria, ticket_messages: [{ count: i + 1 }],
}))
const messages = [aria, siro].map((p, i) => ({ id: `m${i + 1}`, ticket_id: 't1', user_id: i ? ME : 'u1', sender_id: i ? ME : 'u1', author_id: i ? ME : 'u1', is_staff_reply: i === 1, content: ['Sigue pasando.', 'Lo estamos mirando.'][i], created_at: at(1), profiles: p }))
const log = ['ban_user', 'change_role', 'rename_character', 'delete_post'].map((action_type, i) => ({ id: `l${i}`, action_type, admin_username: 'siro', target_user_id: 'u1', target_username: 'aria', created_at: at(i), details: { reason: 'spam', days: 7 } }))

const TABLES = {
  profiles: [profile], news, forum_posts: posts, forum_comments: comments, characters, support_tickets: tickets, ticket_messages: messages, avatars: [],
  notifications: ['comment', 'reply', 'ticket_reply'].map((type, i) => ({ id: `x${i}`, user_id: ME, type, title: 'Busco grupo para la cueva', body: 'Voy con mi arquero.', link: '/forum/p1', is_read: i > 0, created_at: at(i), profiles: aria })),
  gallery: [1, 2, 3, 4].map((n) => ({ id: `g${n}`, title: `Captura ${n}`, image_url: '/logo.png', category: 'screenshots', created_at: at(n), uploaded_by: ME })),
}
const RPC = {
  current_profile_status: { banned_until: null, ban_reason: null, email_notifications: true },
  get_ranking: Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, player_name: `Jugador${i + 1}`, level: 60 - i * 3, gold: 990000 >> i, experience: 88000 >> i, is_mine: i === 1 })),
  get_duel_ranking: [{ player_name: 'Yalo', level: 11, duels_won: 9, is_mine: true }],
  friends_state: {
    me: 'siro', unread: 2, appear_offline: false, blocked: [{ username: 'zorro' }], invites: [{ username: 'ana', created_at: at(0) }],
    friends: [
      { username: 'ana', kind: 'friend', online: true, activity: 'host', character_name: 'Elanor', level: 7, zone: 'City', unread: 2 },
      { username: 'dario', kind: 'friend', online: false }, { username: 'carla', kind: 'incoming' }, { username: 'beto', kind: 'outgoing' },
    ],
  },
  messages_with: { username: 'ana', can_send: true, messages: [{ id: 1, mine: false, body: '¿Jugamos?', created_at: at(0) }, { id: 2, mine: true, body: 'Dale, en la ciudad.', created_at: at(0) }] },
  messages_poll: { messages: [], last_id: 2, unread: 2 },
  messages_read: 1,
  admin_get_stats: { total_users: 412, total_characters: 530, total_posts: 88, total_comments: 640, total_news: 12, banned_users: 3, moderators: 2, admins: 1 },
  admin_search_users: [profile, { id: 'u1', username: 'aria', role: 'user' }, { id: 'u2', username: 'brom', role: 'moderator' }].map((u, i) => ({ ...u, email: `jugador${i}@example.com`, created_at: at(i * 9), character_count: i + 1, banned_until: i === 1 ? '2099-01-01T00:00:00Z' : null })),
  admin_get_user_detail: { profile: { id: 'u1', username: 'aria', role: 'user', email: 'jugador1@example.com', created_at: at(40), banned_until: null }, characters, recent_posts: posts, recent_comments: comments, posts, comments, ban_history: [], action_history: log, support_tickets: tickets },
  admin_get_action_log: log,
}

export const user = {
  id: ME, aud: 'authenticated', role: 'authenticated', email: 'siro@example.com', email_confirmed_at: at(300), created_at: at(300),
  app_metadata: { provider: 'email' }, user_metadata: { username: 'siro', agreement_version: AGREEMENT_VERSION }, identities: [],
}
const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
export const session = {
  access_token: `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: ME, role: 'authenticated', exp: 4102444800 })}.x`,
  refresh_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user,
}

/** La respuesta de Supabase a un pedido: { status, headers, body } */
export function answer(url, headers) {
  const { pathname, searchParams } = new URL(url)
  const json = (body, extra = {}) => ({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': '*', 'content-type': 'application/json', ...extra }, body: JSON.stringify(body) })
  const rpc = pathname.match(/\/rpc\/(\w+)/)?.[1]
  if (rpc) return rpc in RPC ? json(RPC[rpc]) : { ...json({ code: 'PGRST202', message: `ui_fixtures: falta ${rpc}` }), status: 404 }
  if (pathname.startsWith('/auth/')) return json(user)
  const table = pathname.match(/\/rest\/v1\/(\w+)/)?.[1]
  if (!table) return json([])
  let rows = TABLES[table] ?? []
  for (const [key, value] of searchParams) if (value.startsWith('eq.') && key in (rows[0] ?? {})) rows = rows.filter((r) => String(r[key]) === value.slice(3))
  if ((headers.accept ?? '').includes('pgrst.object')) return json(rows[0] ?? null)
  // como Supabase: la página que se pidió, y el total aparte
  const from = Number(searchParams.get('offset') ?? 0), page = rows.slice(from, from + Number(searchParams.get('limit') ?? rows.length))
  return json(page, { 'content-range': `${from}-${Math.max(from, from + page.length - 1)}/${rows.length}` })
}
