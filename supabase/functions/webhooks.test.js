// Las dos funciones de punta a punta, con la base y Resend de mentira: quién las puede llamar y a quién le llega.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { serviceKey } from './_shared/webhook.ts'
import { canReceive, sendAll } from './send-news-notification/send.ts'

const db = vi.hoisted(() => ({ tables: {}, keys: [] }))
vi.mock('https://esm.sh/@supabase/supabase-js@2', () => ({
  createClient: (_url, key) => {
    db.keys.push(key)
    return { from: (table) => {
      const query = new Proxy({}, { get: (_, method) => (method === 'then' ? (done) => done(db.tables[table]) : () => query) })
      return query
    } }
  },
}))

const jwt = (role) => ['{"alg":"HS256"}', JSON.stringify({ role })].map((part) => btoa(part).replace(/=+$/, '')).join('.') + '.firma'
const WEBHOOK = `Bearer ${jwt('service_role')}` // no es la clave que tienen las funciones: así pasa en producción
const RESEND_422 = { statusCode: 422, name: 'validation_error', message: 'Invalid `to` field. Please use our testing email address instead of domains like `example.com`. See our documentation for more information.' }

let handler, outbox, resend
const load = async (name) => { vi.resetModules(); await import(`./${name}/index.ts`) }
const call = (body, authorization = WEBHOOK) => handler(new Request('https://x.test', { method: 'POST', body: JSON.stringify(body), headers: authorization ? { authorization } : {} }))

beforeEach(() => {
  db.keys = []
  outbox = []
  resend = () => null
  vi.stubGlobal('Deno', { env: { get: (name) => (name === 'SUPABASE_SERVICE_ROLE_KEY' ? 'otra-clave' : name) }, serve: (fn) => { handler = fn } })
  vi.stubGlobal('fetch', async (_url, { body }) => {
    const mails = [JSON.parse(body)].flat()
    const error = resend(mails)
    if (error) return Response.json(error, { status: error.statusCode })
    outbox.push(...mails)
    return Response.json({ data: [] })
  })
  for (const method of ['log', 'error']) vi.spyOn(console, method).mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

const NEWS = { record: { id: 'n1', tag: 'update', title: 'New', title_i18n: { en: 'New', es: 'Nuevo' }, content: '' } }
const TICKET = { record: { id: 't1', user_id: 'u1', subject: 'Ayuda' } }

describe.each([['send-news-notification', NEWS], ['send-ticket-notification', TICKET]])('%s', (name, body) => {
  beforeEach(async () => {
    db.tables = { profiles: { data: name.includes('news') ? [{ email: 'a@vetus.gg' }] : { username: 'aria' } }, ticket_messages: { data: [] } }
    await load(name)
  })

  it('answers the webhook even if its key is not the one the functions have', async () => {
    expect((await call(body)).status).toBe(200)
    expect(outbox).toHaveLength(1)
    expect(db.keys).toEqual([WEBHOOK.slice(7)]) // lee la base con la clave del que llama
  })

  it.each([['nobody', null], ['a visitor', `Bearer ${jwt('anon')}`], ['a player', `Bearer ${jwt('authenticated')}`], ['garbage', 'Bearer x.y.z'], ['another scheme', `Basic ${jwt('service_role')}`]])('sends nothing for %s', async (_, authorization) => {
    expect((await call(body, authorization)).status).toBe(401)
    expect([outbox, db.keys]).toEqual([[], []])
  })

  it('sends nothing with a forged key: the database rejects it', async () => {
    db.tables.profiles = { data: null, error: { message: 'JWSError JWSInvalidSignature' } }
    expect((await call(body)).status).toBe(500)
    expect(outbox).toEqual([])
  })

  it('is deployed with the signature check on', () => {
    const config = readFileSync(join(import.meta.dirname, '../config.toml'), 'utf8')
    expect(config.replace(/\r/g, '')).toContain(`[functions.${name}]\nverify_jwt = true`)
  })
})

describe('news emails', () => {
  beforeEach(() => load('send-news-notification'))
  const subscribers = (...list) => { db.tables = { profiles: { data: list.map(([email, preferred_language]) => ({ email, preferred_language })) } } }

  // 2026-12-26: una cuenta de prueba @example.com dejó a los otros 29 suscriptos sin el email.
  it('one address that cannot receive mail does not leave the rest without theirs', async () => {
    subscribers(['a@vetus.gg'], ['prueba@example.com'], ['b@vetus.gg', 'es'])
    resend = (mails) => (mails.some((m) => m.to.endsWith('@example.com')) ? RESEND_422 : null)
    const response = await call(NEWS)
    expect(await response.json()).toEqual({ sent: 2, skipped: 1, failed: [] })
    expect(outbox.map((m) => [m.to, m.subject])).toEqual([['a@vetus.gg', 'Vetus Rex — New'], ['b@vetus.gg', 'Vetus Rex — Nuevo']])
  })

  it('a language that fails does not stop the others, and the answer says so', async () => {
    subscribers(['a@vetus.gg', 'en'], ['b@vetus.gg', 'es'])
    resend = (mails) => (mails[0].to === 'a@vetus.gg' ? { statusCode: 500, message: 'x' } : null)
    const response = await call(NEWS)
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ sent: 1, skipped: 0, failed: ['en'] })
  })
})

describe('sendAll', () => {
  const people = (n) => Array.from({ length: n }, (_, i) => `p${i}@vetus.gg`)

  it('finds the addresses Resend rejects, sends the rest once and in batches of 50', async () => {
    const bad = new Set(['p3@vetus.gg', 'p77@vetus.gg']), got = [], sizes = []
    const result = await sendAll(people(120), async (batch) => {
      sizes.push(batch.length)
      if (batch.some((e) => bad.has(e))) return Response.json(RESEND_422, { status: 422 })
      got.push(...batch)
      return Response.json({})
    })
    expect(result).toEqual({ sent: 118, skipped: 2 })
    expect(got.sort()).toEqual(people(120).filter((e) => !bad.has(e)).sort())
    expect(Math.max(...sizes)).toBe(50)
    expect(sizes.length).toBeLessThan(30)
  })

  it('does not split when the problem is not an address', async () => {
    const post = vi.fn(async () => Response.json({ message: 'Invalid `from` field' }, { status: 422 }))
    await expect(sendAll(people(50), post)).rejects.toThrow('Resend API error 422')
    expect(post).toHaveBeenCalledTimes(1)
  })

  it.each([['a@vetus.gg', true], ['a@example.org', false], ['a@mail.example.com', false], ['a@x.test', false], ['a@notexample.com', true], ['a@contest.com', true], ['sin-arroba', false], ['a@b', false]])('canReceive %s: %s', (email, ok) => expect(canReceive(email)).toBe(ok))
})

describe('serviceKey', () => {
  const key = (authorization) => serviceKey(new Request('https://x.test', { headers: { authorization } }))
  it('takes the old keys (JWT) and the new ones', () => {
    expect(key(WEBHOOK)).toBe(WEBHOOK.slice(7))
    expect(key('Bearer sb_secret_abc')).toBe('sb_secret_abc')
    expect(key('Bearer sb_publishable_abc')).toBeNull()
  })
})
