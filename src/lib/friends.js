// Amigos: la MISMA lista que el juego (ventana de Amigos con J y panel de la selección de
// personaje). No hay tablas a la vista: todo pasa por las funciones SECURITY DEFINER de la
// migración 0005_friends.sql del repo del juego (siropregno/Vetus-Rex, supabase/migrations),
// con los mismos parámetros que scripts/network/FriendsService.gd. De los demás solo se ve el
// nombre de usuario.
//
// Bloquear y la zona de cada amigo vienen de 0007_friends_block_and_zone.sql: friends_state trae
// "blocked" (y entonces se puede bloquear, como en el juego) y "zone" en los amigos en línea.
//
// Los mensajes entre amigos vienen de 0008_direct_messages.sql: message_send, messages_with,
// messages_read, messages_poll y "unread" en friends_state (y entonces se puede escribir). Solo
// entre amigos aceptados, hasta 200 caracteres, sin "visto"; no son los susurros del juego.
//
// La web no publica presencia (presence_update ni presence_clear): "en línea" quiere decir
// "con el juego abierto". Las invitaciones a partidas solo se muestran (y se pueden descartar);
// para unirse hay que abrir el juego, así que la dirección y el puerto no se guardan acá.
//
// Este módulo no importa el cliente de Supabase: createFriendsApi(client) recibe uno (el real
// en lib/database.js, uno falso en los tests).

export const MAX_USERNAME = 32
export const POLL_MS = 30000
export const MAX_MESSAGE = 200
// Con una conversación abierta se pregunta por lo nuevo cada 5 s (el juego, cada 15 s).
export const MESSAGE_POLL_MS = 5000
// messages_with trae de a 50.
export const MESSAGE_PAGE = 50
export const KINDS = ['friend', 'incoming', 'outgoing']

const RESULT_GROUP = {
  friend_request: 'request',
  friend_respond: 'respond',
  friend_remove: 'remove',
  friend_block: 'block',
  friend_unblock: 'unblock',
  message_send: 'message',
  friends_set_appear_offline: 'hide',
}

// Lo que devuelve cada función (0005_friends.sql y 0007_friends_block_and_zone.sql) y cómo se
// muestra. friend_request devuelve "blocked" si yo bloqueé a ese jugador.
const RESULT_TONE = {
  request: { sent: 'success', accepted: 'success', pending: 'info', already: 'info', not_found: 'error', self: 'error', too_many: 'error', blocked: 'error' },
  respond: { accepted: 'success', declined: 'info', no_request: 'error' },
  remove: { removed: 'success', not_friends: 'info' },
  block: { blocked: 'success', not_found: 'error', self: 'error' },
  unblock: { unblocked: 'success', not_blocked: 'info' },
  message: { sent: 'success', not_friends: 'error', empty: 'error', too_fast: 'error' },
  hide: { hidden: 'success', visible: 'success', invalid: 'error' },
}

const text = (v) => (typeof v === 'string' ? v : '')

const toInt = (v) => {
  const n = Number.parseInt(v, 10)
  return Number.isFinite(n) ? n : 0
}

/** El nombre como lo manda el juego: sin espacios a los lados y hasta 32 letras. */
export const cleanUsername = (name) => text(name).trim().slice(0, MAX_USERNAME)

/** El mismo jugador (los nombres de usuario no distinguen mayúsculas, como en la base). */
export const sameUser = (a, b) => text(a).toLowerCase() === text(b).toLowerCase()

/**
 * Un mensaje como lo guarda la base (messages_clean de 0008): sin caracteres de control (los
 * saltos de línea tampoco), sin espacios en las puntas y hasta 200 caracteres.
 */
export const cleanMessage = (body) => {
  const flat = Array.from(text(body), (c) => {
    const n = c.codePointAt(0)
    return n < 32 || (n >= 127 && n < 160) ? ' ' : c
  }).join('')
  return Array.from(flat.trim()).slice(0, MAX_MESSAGE).join('').trim()
}

/** La base no tiene la función (migración sin aplicar): PostgREST responde 404 / PGRST202. */
export const isMissingFunction = (error, status) => {
  if (!error) return false
  const code = String(error.code ?? '')
  return code === 'PGRST202' || code === '42883' || status === 404
}

/** Lo que devolvió una función que devuelve TEXT ("sent", "accepted"...). */
export const rpcText = (data) => {
  if (typeof data !== 'string') return ''
  const trimmed = data.trim()
  if (trimmed.startsWith('"')) {
    try {
      const parsed = JSON.parse(trimmed)
      if (typeof parsed === 'string') return parsed
    } catch {
      // queda como vino
    }
  }
  return trimmed
}

// Pedidos recibidos, después amigos en línea, después los demás amigos y al final los pedidos
// enviados; por nombre dentro de cada grupo (igual que el juego).
const rank = (f) => {
  if (f.kind === 'incoming') return 0
  if (f.kind === 'friend' && f.online) return 1
  if (f.kind === 'friend') return 2
  return 3
}

export const compareFriends = (a, b) => {
  const diff = rank(a) - rank(b)
  if (diff !== 0) return diff
  const an = a.username.toLowerCase()
  const bn = b.username.toLowerCase()
  if (an < bn) return -1
  if (an > bn) return 1
  return 0
}

// Lo que devuelve una función JSONB: a veces llega como texto.
const asObject = (data) => {
  let raw = data
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      raw = null
    }
  }
  return raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw : null
}

/**
 * La respuesta de friends_state, limpia y ordenada:
 * { me, friends: [{ username, kind, online, activity, characterName, level, zone, unread }],
 *   invites: [{ username, createdAt }], blocked: [username], canBlock, unread, canMessage }
 * zone: la zona del juego en inglés ("City"), vacía en el menú o fuera de toda zona.
 * canBlock: la base tiene 0007 (la respuesta trae "blocked"), como mira el juego.
 * unread: mensajes sin leer (de cada amigo y en total); canMessage: la base tiene 0008.
 */
export const parseFriendsState = (data) => {
  const raw = asObject(data)
  const valid = raw !== null
  const friends = []
  const invites = []
  if (valid) {
    for (const f of Array.isArray(raw.friends) ? raw.friends : []) {
      if (!f || typeof f !== 'object' || !text(f.username)) continue
      friends.push({
        username: f.username,
        kind: KINDS.includes(f.kind) ? f.kind : 'friend',
        online: f.online === true,
        activity: text(f.activity),
        characterName: text(f.character_name),
        level: toInt(f.level),
        zone: text(f.zone).trim(),
        unread: Math.max(0, toInt(f.unread)),
      })
    }
    for (const i of Array.isArray(raw.invites) ? raw.invites : []) {
      if (!i || typeof i !== 'object' || !text(i.username)) continue
      invites.push({ username: i.username, createdAt: text(i.created_at) })
    }
  }
  friends.sort(compareFriends)
  const canBlock = valid && Array.isArray(raw.blocked)
  const blocked = canBlock
    ? raw.blocked.map((b) => text(b?.username)).filter(Boolean)
      .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
    : []
  const canMessage = valid && raw.unread !== undefined && raw.unread !== null
  // 0011 (companion fase 4): "Aparecer desconectado". Sin la clave, la base no lo tiene.
  const canHide = valid && typeof raw.appear_offline === 'boolean'
  return {
    me: valid ? text(raw.me) : '',
    friends,
    invites,
    blocked,
    canBlock,
    unread: canMessage ? Math.max(0, toInt(raw.unread)) : 0,
    canMessage,
    canHide,
    appearOffline: canHide && raw.appear_offline === true,
  }
}

/** Lo que suma el número de Amigos: pedidos recibidos y mensajes sin leer. */
export const friendsNews = (state) =>
  state ? state.friends.filter((f) => f.kind === 'incoming').length + (state.unread || 0) : 0

const parseMessage = (m, withFrom) => {
  if (!m || typeof m !== 'object') return null
  const id = Number(m.id)
  const body = text(m.body)
  if (!Number.isSafeInteger(id) || id <= 0 || !body) return null
  const out = { id, body, createdAt: text(m.created_at) }
  if (withFrom) {
    out.from = text(m.from)
    return out.from ? out : null
  }
  out.mine = m.mine === true
  return out
}

/**
 * messages_with: { username, canSend, messages: [{ id, mine, body, createdAt }] }, del más viejo
 * al más nuevo. username vacío = no hay ningún jugador con ese nombre.
 */
export const parseConversation = (data) => {
  const raw = asObject(data)
  const messages = (Array.isArray(raw?.messages) ? raw.messages : [])
    .map((m) => parseMessage(m, false)).filter(Boolean)
    .sort((a, b) => a.id - b.id)
  return { username: text(raw?.username), canSend: raw?.can_send === true, messages }
}

/**
 * messages_poll: { messages: [{ id, from, body, createdAt }], lastId, unread }. lastId es desde
 * dónde seguir; nunca vuelve para atrás.
 */
export const parsePoll = (data, after = 0) => {
  const raw = asObject(data)
  const messages = (Array.isArray(raw?.messages) ? raw.messages : [])
    .map((m) => parseMessage(m, true)).filter(Boolean)
    .sort((a, b) => a.id - b.id)
  const last = Math.max(toInt(after), toInt(raw?.last_id), ...messages.map((m) => m.id))
  return { messages, lastId: last, unread: Math.max(0, toInt(raw?.unread)) }
}

/** Une dos tandas de mensajes de una conversación: sin repetir y por id. */
export const mergeMessages = (current, incoming) => {
  const byId = new Map()
  for (const m of current) byId.set(m.id, m)
  for (const m of incoming) byId.set(m.id, m)
  return [...byId.values()].sort((a, b) => a.id - b.id)
}

/** El estado de un amigo como clave de i18n: "En el menú", "Jugando solo (Elanor, nivel 7)"... */
export const friendStatus = (f) => {
  if (f.kind === 'incoming') return { key: 'friends.status.incoming', params: {} }
  if (f.kind === 'outgoing') return { key: 'friends.status.outgoing', params: {} }
  if (!f.online) return { key: 'friends.status.offline', params: {} }
  if (['host', 'client', 'solo'].includes(f.activity)) {
    if (f.characterName) {
      return { key: `friends.status.${f.activity}Who`, params: { name: f.characterName, level: f.level } }
    }
    return { key: `friends.status.${f.activity}`, params: {} }
  }
  return { key: 'friends.status.menu', params: {} }
}

/**
 * La zona del amigo (en inglés, como la manda el juego) cuando está jugando; '' si no. Se
 * muestra después del estado: "Jugando solo (Elanor, nivel 7) · Ciudad".
 */
export const friendZone = (f) => (f.kind === 'friend' && f.online && f.activity !== 'menu' ? f.zone || '' : '')

/** Está jugando (no en el menú): para el color del punto. */
export const isPlaying = (f) => f.kind === 'friend' && f.online && ['host', 'client', 'solo'].includes(f.activity)

/**
 * El aviso para lo que devolvió cada función: { key, params, tone } o null si no hay nada
 * que decir (rechazar un pedido que ya no estaba).
 */
export const resultMessage = (fn, code, username, accepted = true) => {
  const params = { name: username }
  if (code === 'denied') return { key: 'friends.result.denied', params, tone: 'error' }
  const group = RESULT_GROUP[fn]
  const tone = group ? RESULT_TONE[group][code] : undefined
  if (!tone) return { key: 'friends.result.network', params, tone: 'error' }
  if (fn === 'friend_respond' && code === 'no_request' && !accepted) return null
  return { key: `friends.result.${group}.${code}`, params, tone }
}

const UNAVAILABLE = { key: 'friends.result.unavailable', params: {}, tone: 'error' }
const NETWORK = { key: 'friends.result.network', params: {}, tone: 'error' }

/** Las llamadas, con el cliente de Supabase que se le pase. Ninguna tira excepciones. */
export const createFriendsApi = (client) => {
  const call = async (fn, params) => {
    try {
      const { data, error, status } = await client.rpc(fn, params)
      if (error) return { data: null, error, unavailable: isMissingFunction(error, status) }
      return { data, error: null, unavailable: false }
    } catch (error) {
      return { data: null, error, unavailable: false }
    }
  }

  const act = async (fn, params) => {
    const res = await call(fn, params)
    if (res.error) {
      return { code: '', error: res.error, unavailable: res.unavailable, message: res.unavailable ? UNAVAILABLE : NETWORK }
    }
    const code = rpcText(res.data)
    return { code, error: null, unavailable: false, message: resultMessage(fn, code, params.p_username, params.p_accept ?? true) }
  }

  return {
    /** friends_state: { state, error, unavailable }. */
    async getState() {
      const res = await call('friends_state', {})
      if (res.error) return { state: null, error: res.error, unavailable: res.unavailable }
      return { state: parseFriendsState(res.data), error: null, unavailable: false }
    },

    /** friend_request por nombre de usuario (como "Agregar" en el juego). */
    async sendRequest(username) {
      const name = cleanUsername(username)
      if (!name) {
        return { code: 'empty', error: null, unavailable: false, message: { key: 'friends.result.empty', params: {}, tone: 'error' } }
      }
      return act('friend_request', { p_username: name })
    },

    accept: (username) => act('friend_respond', { p_username: username, p_accept: true }),
    decline: (username) => act('friend_respond', { p_username: username, p_accept: false }),

    /** Quitar un amigo o cancelar un pedido enviado. */
    remove: (username) => act('friend_remove', { p_username: username }),

    /** Bloquear (deja de ser amigo y no puede mandar pedidos ni invitaciones) y desbloquear. */
    block: (username) => act('friend_block', { p_username: username }),
    unblock: (username) => act('friend_unblock', { p_username: username }),

    /** Aparecer desconectado (0011): los amigos no ven que juego, salvo a quien invito. */
    setAppearOffline: (on) => act('friends_set_appear_offline', { p_on: on === true }),

    /** Descartar la invitación de un amigo a su partida. */
    dismissInvite: (username) => call('invite_dismiss', { p_username: username }),

    /** message_send: el texto se limpia antes, como lo va a guardar la base. */
    async sendMessage(username, body) {
      const clean = cleanMessage(body)
      if (!clean) {
        return { code: 'empty', error: null, unavailable: false, message: resultMessage('message_send', 'empty', username) }
      }
      return act('message_send', { p_username: username, p_body: clean })
    },

    /** messages_with: { conversation, error, unavailable }; before = id para los anteriores. */
    async conversation(username, before = null) {
      const res = await call('messages_with', { p_username: username, p_before: before })
      if (res.error) return { conversation: null, error: res.error, unavailable: res.unavailable }
      return { conversation: parseConversation(res.data), error: null, unavailable: false }
    },

    /** messages_read: lo que me mandó ese jugador queda leído. */
    markRead: (username) => call('messages_read', { p_username: username }),

    /** messages_poll: { poll, error }; after null = solo desde dónde seguir. */
    async pollMessages(after = null) {
      const res = await call('messages_poll', { p_after: after })
      if (res.error) return { poll: null, error: res.error, unavailable: res.unavailable }
      return { poll: parsePoll(res.data, after ?? 0), error: null, unavailable: false }
    },
  }
}
