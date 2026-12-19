import { describe, it, expect } from 'vitest'
import {
  MAX_USERNAME,
  cleanUsername,
  isMissingFunction,
  rpcText,
  parseFriendsState,
  friendStatus,
  friendZone,
  isPlaying,
  resultMessage,
  createFriendsApi,
  MAX_MESSAGE,
  cleanMessage,
  sameUser,
  friendsNews,
  parseConversation,
  parsePoll,
  mergeMessages,
} from './friends'
import en from '../i18n/en.json'
import es from '../i18n/es.json'
import de from '../i18n/de.json'

// Un cliente de Supabase falso: anota cada rpc y responde lo que diga `responses` (un valor o
// una función de los parámetros).
const fakeClient = (responses = {}) => {
  const calls = []
  return {
    calls,
    rpc: async (fn, params) => {
      calls.push([fn, params])
      const r = responses[fn]
      if (r instanceof Error) throw r
      const out = typeof r === 'function' ? r(params) : r
      return out ?? { data: null, error: null, status: 200 }
    },
  }
}

const ok = (data) => ({ data, error: null, status: 200 })

describe('parseFriendsState', () => {
  const state = {
    me: 'Tomas',
    friends: [
      { username: 'zeta', kind: 'friend', online: false, activity: '', character_name: '', level: 0, address: '', port: 0, needs_password: false },
      { username: 'Beto', kind: 'outgoing', online: false },
      { username: 'ana', kind: 'friend', online: true, activity: 'solo', character_name: 'Elanor', level: 7, address: '1.2.3.4', port: 7777 },
      { username: 'Carla', kind: 'incoming', online: false },
      { username: 'Dario', kind: 'friend', online: true, activity: 'menu' },
    ],
    invites: [{ username: 'ana', created_at: '2026-12-16T10:00:00Z' }],
  }

  it('reads the zone and who I blocked (0007), and knows it can block', () => {
    const parsed = parseFriendsState({
      ...state,
      friends: [...state.friends, { username: 'Rulo', kind: 'friend', online: true, activity: 'host', zone: ' City ' }],
      blocked: [{ username: 'zorro' }, { username: 'Bruno' }, { nope: 1 }, null],
    })
    expect(parsed.canBlock).toBe(true)
    expect(parsed.blocked).toEqual(['Bruno', 'zorro'])
    expect(parsed.friends.find((f) => f.username === 'Rulo').zone).toBe('City')
    expect(parsed.friends.find((f) => f.username === 'ana').zone).toBe('')
  })

  it('reads the unread messages (0008) and knows it can write', () => {
    const parsed = parseFriendsState({
      ...state,
      friends: [{ username: 'ana', kind: 'friend', online: true, activity: 'solo', unread: 3 }, { username: 'Carla', kind: 'incoming', unread: -2 }],
      unread: 3,
    })
    expect(parsed.canMessage).toBe(true)
    expect(parsed.unread).toBe(3)
    expect(parsed.friends.find((f) => f.username === 'ana').unread).toBe(3)
    expect(parsed.friends.find((f) => f.username === 'Carla').unread).toBe(0)
    expect(friendsNews(parsed)).toBe(4)
  })

  it('without 0008 there are no messages (like the game)', () => {
    const parsed = parseFriendsState(state)
    expect(parsed.canMessage).toBe(false)
    expect(parsed.unread).toBe(0)
    expect(friendsNews(parsed)).toBe(1)
    expect(friendsNews(null)).toBe(0)
  })

  it('without 0007 there is nothing blocked and no block button (like the game)', () => {
    const parsed = parseFriendsState(state)
    expect(parsed.canBlock).toBe(false)
    expect(parsed.blocked).toEqual([])
  })

  it('orders like the game: incoming, online friends, offline friends, outgoing', () => {
    const { friends } = parseFriendsState(state)
    expect(friends.map((f) => f.username)).toEqual(['Carla', 'ana', 'Dario', 'zeta', 'Beto'])
  })

  it('keeps my username and the invites', () => {
    const parsed = parseFriendsState(state)
    expect(parsed.me).toBe('Tomas')
    expect(parsed.invites).toEqual([{ username: 'ana', createdAt: '2026-12-16T10:00:00Z' }])
  })

  it('does not keep the join address or port', () => {
    const ana = parseFriendsState(state).friends.find((f) => f.username === 'ana')
    expect(ana).toEqual({ username: 'ana', kind: 'friend', online: true, activity: 'solo', characterName: 'Elanor', level: 7, zone: '', unread: 0 })
  })

  it('accepts the state as a JSON string', () => {
    expect(parseFriendsState(JSON.stringify(state)).friends).toHaveLength(5)
  })

  it('drops broken entries and treats an unknown kind as a friend', () => {
    const parsed = parseFriendsState({
      me: null,
      friends: [null, 'x', { username: '' }, { kind: 'friend' }, { username: 'ok', kind: 'weird', online: 'yes' }],
      invites: [{ username: '' }, { created_at: 'x' }],
    })
    expect(parsed.me).toBe('')
    expect(parsed.friends).toEqual([{ username: 'ok', kind: 'friend', online: false, activity: '', characterName: '', level: 0, zone: '', unread: 0 }])
    expect(parsed.invites).toEqual([])
  })

  it('returns an empty state for garbage', () => {
    for (const bad of [null, undefined, 'not json', [], 42]) {
      expect(parseFriendsState(bad)).toEqual({ me: '', friends: [], invites: [], blocked: [], canBlock: false, unread: 0, canMessage: false, canHide: false, appearOffline: false })
    }
  })
})

describe('friendStatus', () => {
  const friend = (extra) => ({ username: 'a', kind: 'friend', online: true, activity: 'menu', characterName: '', level: 0, ...extra })

  it('covers requests and offline friends', () => {
    expect(friendStatus(friend({ kind: 'incoming' })).key).toBe('friends.status.incoming')
    expect(friendStatus(friend({ kind: 'outgoing' })).key).toBe('friends.status.outgoing')
    expect(friendStatus(friend({ online: false, activity: 'solo' })).key).toBe('friends.status.offline')
  })

  it('names the character when the game sent one', () => {
    expect(friendStatus(friend({ activity: 'solo', characterName: 'Elanor', level: 7 }))).toEqual({
      key: 'friends.status.soloWho',
      params: { name: 'Elanor', level: 7 },
    })
    expect(friendStatus(friend({ activity: 'host' })).key).toBe('friends.status.host')
    expect(friendStatus(friend({ activity: 'client', characterName: 'Bo', level: 2 })).key).toBe('friends.status.clientWho')
  })

  it('falls back to the menu', () => {
    expect(friendStatus(friend({ activity: '' })).key).toBe('friends.status.menu')
    expect(friendStatus(friend({ activity: 'something-new' })).key).toBe('friends.status.menu')
  })

  it('isPlaying is only for online friends in the world', () => {
    expect(isPlaying(friend({ activity: 'solo' }))).toBe(true)
    expect(isPlaying(friend({ activity: 'menu' }))).toBe(false)
    expect(isPlaying(friend({ activity: 'host', online: false }))).toBe(false)
  })
})

describe('messages', () => {
  it('cleans a message like the database does', () => {
    expect(cleanMessage('  hola\nque tal\u0001 ')).toBe('hola que tal')
    expect(cleanMessage('\t\n ')).toBe('')
    expect(cleanMessage(null)).toBe('')
    expect(cleanMessage('x'.repeat(250))).toHaveLength(MAX_MESSAGE)
    expect(cleanMessage(`${'x'.repeat(199)}  y`)).toBe('x'.repeat(199))
    expect(Array.from(cleanMessage('🙂'.repeat(205)))).toHaveLength(MAX_MESSAGE)
  })

  it('compares usernames without case', () => {
    expect(sameUser('Ana', 'ana')).toBe(true)
    expect(sameUser('ana', 'anna')).toBe(false)
    expect(sameUser(null, '')).toBe(true)
  })

  it('reads a conversation, oldest first, and drops broken messages', () => {
    const conv = parseConversation({
      username: 'ana',
      can_send: true,
      messages: [
        { id: 9, mine: true, body: 'dos', created_at: '2026-12-17T10:01:00Z' },
        { id: 3, mine: false, body: 'uno', created_at: '2026-12-17T10:00:00Z' },
        { id: 'x', body: 'roto' }, { id: 4, body: '' }, null,
      ],
    })
    expect(conv).toEqual({
      username: 'ana',
      canSend: true,
      messages: [
        { id: 3, mine: false, body: 'uno', createdAt: '2026-12-17T10:00:00Z' },
        { id: 9, mine: true, body: 'dos', createdAt: '2026-12-17T10:01:00Z' },
      ],
    })
    expect(parseConversation('garbage')).toEqual({ username: '', canSend: false, messages: [] })
    expect(parseConversation(JSON.stringify({ username: 'b', can_send: 'yes', messages: [] })).canSend).toBe(false)
  })

  it('reads a poll and never moves the cursor back', () => {
    const p = parsePoll({ messages: [{ id: 12, from: 'ana', body: 'hola', created_at: 't' }, { id: 13, body: 'sin de' }], last_id: 12, unread: 2 }, 10)
    expect(p).toEqual({ messages: [{ id: 12, from: 'ana', body: 'hola', createdAt: 't' }], lastId: 12, unread: 2 })
    expect(parsePoll({ messages: [], last_id: 5, unread: 0 }, 10).lastId).toBe(10)
    expect(parsePoll(null, 7)).toEqual({ messages: [], lastId: 7, unread: 0 })
    expect(parsePoll({ messages: [], last_id: 40 }).lastId).toBe(40)
  })

  it('merges two batches without repeating', () => {
    const a = [{ id: 1, body: 'a' }, { id: 3, body: 'c' }]
    const b = [{ id: 2, body: 'b' }, { id: 3, body: 'c2' }]
    expect(mergeMessages(a, b)).toEqual([{ id: 1, body: 'a' }, { id: 2, body: 'b' }, { id: 3, body: 'c2' }])
  })
})

describe('friendZone', () => {
  it('only for friends in the world, never in the menu or offline', () => {
    expect(friendZone({ kind: 'friend', online: true, activity: 'solo', zone: 'City' })).toBe('City')
    expect(friendZone({ kind: 'friend', online: true, activity: 'menu', zone: 'City' })).toBe('')
    expect(friendZone({ kind: 'friend', online: false, activity: '', zone: 'City' })).toBe('')
    expect(friendZone({ kind: 'incoming', online: false, zone: 'City' })).toBe('')
    expect(friendZone({ kind: 'friend', online: true, activity: 'client', zone: '' })).toBe('')
  })
})

describe('resultMessage', () => {
  it('maps every friend_request answer of 0005_friends.sql', () => {
    for (const code of ['sent', 'accepted', 'pending', 'already', 'not_found', 'self', 'too_many', 'blocked']) {
      expect(resultMessage('friend_request', code, 'ana').key).toBe(`friends.result.request.${code}`)
    }
    expect(resultMessage('friend_request', 'sent', 'ana')).toEqual({ key: 'friends.result.request.sent', params: { name: 'ana' }, tone: 'success' })
    expect(resultMessage('friend_request', 'not_found', 'x').tone).toBe('error')
  })

  it('maps respond and remove answers', () => {
    expect(resultMessage('friend_respond', 'accepted', 'ana').key).toBe('friends.result.respond.accepted')
    expect(resultMessage('friend_respond', 'declined', 'ana', false).key).toBe('friends.result.respond.declined')
    expect(resultMessage('friend_respond', 'no_request', 'ana', true).key).toBe('friends.result.respond.no_request')
    expect(resultMessage('friend_remove', 'removed', 'ana').key).toBe('friends.result.remove.removed')
    expect(resultMessage('friend_remove', 'not_friends', 'ana').key).toBe('friends.result.remove.not_friends')
  })

  it('maps block and unblock answers of 0007', () => {
    expect(resultMessage('friend_block', 'blocked', 'ana')).toEqual({ key: 'friends.result.block.blocked', params: { name: 'ana' }, tone: 'success' })
    expect(resultMessage('friend_block', 'not_found', 'x').tone).toBe('error')
    expect(resultMessage('friend_block', 'self', 'x').key).toBe('friends.result.block.self')
    expect(resultMessage('friend_unblock', 'unblocked', 'ana').key).toBe('friends.result.unblock.unblocked')
    expect(resultMessage('friend_unblock', 'not_blocked', 'ana').tone).toBe('info')
  })

  it('maps the message_send answers of 0008', () => {
    expect(resultMessage('message_send', 'too_fast', 'ana')).toEqual({ key: 'friends.result.message.too_fast', params: { name: 'ana' }, tone: 'error' })
    expect(resultMessage('message_send', 'not_friends', 'ana').tone).toBe('error')
    expect(resultMessage('message_send', 'sent', 'ana').tone).toBe('success')
  })

  it('says nothing when declining a request that is already gone (like the game)', () => {
    expect(resultMessage('friend_respond', 'no_request', 'ana', false)).toBeNull()
  })

  it('denied and unknown answers', () => {
    expect(resultMessage('friend_remove', 'denied', 'ana').key).toBe('friends.result.denied')
    expect(resultMessage('friend_request', 'what', 'ana').key).toBe('friends.result.network')
    expect(resultMessage('friend_request', '', 'ana').tone).toBe('error')
  })
})

describe('helpers', () => {
  it('cleanUsername trims and cuts to 32 like the game', () => {
    expect(cleanUsername('  ana  ')).toBe('ana')
    expect(cleanUsername('x'.repeat(40))).toHaveLength(MAX_USERNAME)
    expect(cleanUsername(null)).toBe('')
  })

  it('rpcText reads plain and JSON-quoted text', () => {
    expect(rpcText('sent')).toBe('sent')
    expect(rpcText('"accepted"')).toBe('accepted')
    expect(rpcText(null)).toBe('')
    expect(rpcText({ code: 'x' })).toBe('')
  })

  it('isMissingFunction knows PostgREST and Postgres codes', () => {
    expect(isMissingFunction({ code: 'PGRST202' })).toBe(true)
    expect(isMissingFunction({ code: '42883' })).toBe(true)
    expect(isMissingFunction({ code: '' }, 404)).toBe(true)
    expect(isMissingFunction({ code: '500' }, 500)).toBe(false)
    expect(isMissingFunction(null, 404)).toBe(false)
  })
})

describe('createFriendsApi', () => {
  it('getState calls friends_state with no parameters and parses it', async () => {
    const client = fakeClient({ friends_state: ok({ me: 'Tomas', friends: [{ username: 'ana', kind: 'friend', online: true }], invites: [] }) })
    const res = await createFriendsApi(client).getState()
    expect(client.calls).toEqual([['friends_state', {}]])
    expect(res.error).toBeNull()
    expect(res.state.me).toBe('Tomas')
    expect(res.state.friends[0].username).toBe('ana')
  })

  it('getState marks the feature unavailable when the migration is missing', async () => {
    const client = fakeClient({ friends_state: { data: null, error: { code: 'PGRST202', message: 'not found' }, status: 404 } })
    const res = await createFriendsApi(client).getState()
    expect(res).toMatchObject({ state: null, unavailable: true })
  })

  it('getState never throws on a network error', async () => {
    const client = fakeClient({ friends_state: new Error('offline') })
    const res = await createFriendsApi(client).getState()
    expect(res.state).toBeNull()
    expect(res.unavailable).toBe(false)
    expect(res.error.message).toBe('offline')
  })

  it('sendRequest sends the cleaned name as p_username', async () => {
    const client = fakeClient({ friend_request: ok('sent') })
    const res = await createFriendsApi(client).sendRequest('  ana  ')
    expect(client.calls).toEqual([['friend_request', { p_username: 'ana' }]])
    expect(res.code).toBe('sent')
    expect(res.message).toEqual({ key: 'friends.result.request.sent', params: { name: 'ana' }, tone: 'success' })
  })

  it('sendRequest with an empty name does not call the server', async () => {
    const client = fakeClient()
    const res = await createFriendsApi(client).sendRequest('   ')
    expect(client.calls).toEqual([])
    expect(res.code).toBe('empty')
    expect(res.message.key).toBe('friends.result.empty')
  })

  it('accept and decline use friend_respond with p_accept', async () => {
    const client = fakeClient({ friend_respond: ({ p_accept }) => ok(p_accept ? 'accepted' : 'declined') })
    const api = createFriendsApi(client)
    expect((await api.accept('ana')).code).toBe('accepted')
    expect((await api.decline('beto')).code).toBe('declined')
    expect(client.calls).toEqual([
      ['friend_respond', { p_username: 'ana', p_accept: true }],
      ['friend_respond', { p_username: 'beto', p_accept: false }],
    ])
  })

  it('remove uses friend_remove and dismissInvite uses invite_dismiss', async () => {
    const client = fakeClient({ friend_remove: ok('removed') })
    const api = createFriendsApi(client)
    expect((await api.remove('ana')).message.key).toBe('friends.result.remove.removed')
    await api.dismissInvite('ana')
    expect(client.calls).toEqual([
      ['friend_remove', { p_username: 'ana' }],
      ['invite_dismiss', { p_username: 'ana' }],
    ])
  })

  it('block and unblock use friend_block and friend_unblock with p_username', async () => {
    const client = fakeClient({ friend_block: ok('blocked'), friend_unblock: ok('"unblocked"') })
    const api = createFriendsApi(client)
    expect((await api.block('ana')).message.key).toBe('friends.result.block.blocked')
    expect((await api.unblock('ana')).message.key).toBe('friends.result.unblock.unblocked')
    expect(client.calls).toEqual([
      ['friend_block', { p_username: 'ana' }],
      ['friend_unblock', { p_username: 'ana' }],
    ])
  })

  it('messages use message_send, messages_with, messages_read and messages_poll', async () => {
    const client = fakeClient({
      message_send: ok('sent'),
      messages_with: ok({ username: 'ana', can_send: true, messages: [{ id: 1, mine: false, body: 'hola', created_at: 't' }] }),
      messages_poll: ok({ messages: [], last_id: 8, unread: 0 }),
    })
    const api = createFriendsApi(client)
    expect((await api.sendMessage('ana', '  hola\n ')).code).toBe('sent')
    expect((await api.conversation('ana')).conversation.messages).toHaveLength(1)
    await api.conversation('ana', 1)
    await api.markRead('ana')
    expect((await api.pollMessages()).poll.lastId).toBe(8)
    await api.pollMessages(8)
    expect(client.calls).toEqual([
      ['message_send', { p_username: 'ana', p_body: 'hola' }],
      ['messages_with', { p_username: 'ana', p_before: null }],
      ['messages_with', { p_username: 'ana', p_before: 1 }],
      ['messages_read', { p_username: 'ana' }],
      ['messages_poll', { p_after: null }],
      ['messages_poll', { p_after: 8 }],
    ])
  })

  it('an empty message is not sent', async () => {
    const client = fakeClient()
    const res = await createFriendsApi(client).sendMessage('ana', ' \n ')
    expect(res.code).toBe('empty')
    expect(res.message.key).toBe('friends.result.message.empty')
    expect(client.calls).toEqual([])
  })

  it('a conversation or poll that fails says so', async () => {
    const missing = fakeClient({ messages_with: { data: null, error: { code: 'PGRST202' }, status: 404 } })
    expect((await createFriendsApi(missing).conversation('ana')).unavailable).toBe(true)
    const down = fakeClient({ messages_poll: new Error('offline') })
    const res = await createFriendsApi(down).pollMessages(3)
    expect(res.poll).toBeNull()
    expect(res.error).toBeTruthy()
  })

  it('an action that fails says why', async () => {
    const missing = fakeClient({ friend_remove: { data: null, error: { code: '42883' }, status: 404 } })
    expect((await createFriendsApi(missing).remove('ana')).message.key).toBe('friends.result.unavailable')
    const down = fakeClient({ friend_request: new Error('offline') })
    const res = await createFriendsApi(down).sendRequest('ana')
    expect(res.unavailable).toBe(false)
    expect(res.message.key).toBe('friends.result.network')
  })
})

describe('translations', () => {
  const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj)
  const shape = (obj) =>
    Object.entries(obj).flatMap(([k, v]) => (typeof v === 'object' ? shape(v).map((s) => `${k}.${s}`) : [k])).sort()

  it('en, es and de have the same friends keys', () => {
    expect(shape(es.friends)).toEqual(shape(en.friends))
    expect(shape(de.friends)).toEqual(shape(en.friends))
    for (const lang of [en, es, de]) {
      expect(typeof lang.nav.friends).toBe('string')
      expect(typeof lang.profile.tabFriends).toBe('string')
    }
  })

  it('every key the module can return exists', () => {
    const keys = new Set(['friends.result.empty', 'friends.result.unavailable', 'friends.result.network'])
    for (const kind of ['friend', 'incoming', 'outgoing']) {
      for (const online of [true, false]) {
        for (const activity of ['menu', 'solo', 'host', 'client', '']) {
          for (const characterName of ['', 'Elanor']) {
            keys.add(friendStatus({ kind, online, activity, characterName, level: 3 }).key)
          }
        }
      }
    }
    const codes = {
      friend_request: ['sent', 'accepted', 'pending', 'already', 'not_found', 'self', 'too_many', 'blocked', 'denied', '?'],
      friend_respond: ['accepted', 'declined', 'no_request', 'denied'],
      friend_remove: ['removed', 'not_friends', 'denied'],
      friend_block: ['blocked', 'not_found', 'self', 'denied'],
      friend_unblock: ['unblocked', 'not_blocked', 'denied'],
      message_send: ['sent', 'not_friends', 'empty', 'too_fast', 'denied'],
    }
    for (const [fn, list] of Object.entries(codes)) {
      for (const code of list) keys.add(resultMessage(fn, code, 'ana').key)
    }
    for (const key of keys) {
      for (const lang of [en, es, de]) expect(typeof get(lang, key), key).toBe('string')
    }
  })
})

describe('aparecer desconectado (0011)', () => {
  it('friends_state dice si la base lo tiene y cómo está', () => {
    expect(parseFriendsState({ friends: [], appear_offline: true })).toMatchObject({ canHide: true, appearOffline: true })
    expect(parseFriendsState({ friends: [], appear_offline: false })).toMatchObject({ canHide: true, appearOffline: false })
    expect(parseFriendsState({ friends: [] })).toMatchObject({ canHide: false, appearOffline: false })
    expect(parseFriendsState(null)).toMatchObject({ canHide: false, appearOffline: false })
  })

  it('se prende y se apaga con friends_set_appear_offline', async () => {
    const client = fakeClient({ friends_set_appear_offline: (p) => ({ data: p.p_on ? 'hidden' : 'visible', error: null, status: 200 }) })
    const api = createFriendsApi(client)
    const on = await api.setAppearOffline(true)
    expect(client.calls[0]).toEqual(['friends_set_appear_offline', { p_on: true }])
    expect(on.message).toEqual({ key: 'friends.result.hide.hidden', params: { name: undefined }, tone: 'success' })
    expect((await api.setAppearOffline(false)).message.key).toBe('friends.result.hide.visible')
    const old = createFriendsApi(fakeClient({ friends_set_appear_offline: { data: null, error: { code: 'PGRST202' }, status: 404 } }))
    expect((await old.setAppearOffline(true)).unavailable).toBe(true)
  })
})
