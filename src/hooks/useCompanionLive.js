import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  channelName, gameInChannel, readLiveState, readChat, mergeChat, readSaid, sayCommand, sayProblem, SAY_TIMEOUT_MS,
} from '../lib/companionLive'
import logger from '../utils/logger'

// El canal en vivo del companion (ver lib/companionLive.js): el celular se une al canal privado
// de su cuenta, se anota con presencia {kind: 'phone', map} y recibe el estado del juego. Solo con
// la página a la vista: al ocultarla se va del canal y el juego deja de transmitir.
//
// Devuelve {status: 'off'|'connecting'|'on'|'error', game: {char, name}|null, state, sendMarker,
// chat, say}. state es el último estado recibido con `at` (Date.now() al llegar). chat: {run, lines}
// o null (el chat de la partida, fase 4); say(texto, a) -> Promise<{ok, why}>.

// Realtime deja 5 anotaciones de presencia cada 30 s por cliente: cambiar de pestaña rápido no
// tiene que gastarlas.
const TRACK_DELAY_MS = 800
// El juego contesta 'sync' cada 2 s como mucho (CompanionLink.SYNC_GAP).
const SYNC_GAP_MS = 2500

const usePageVisible = () => {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState === 'visible')
  useEffect(() => {
    const on = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  return visible
}

export const useCompanionLive = ({ userId, enabled, onMap }) => {
  const visible = usePageVisible()
  const [status, setStatus] = useState('off')
  const [game, setGame] = useState(null)
  const [state, setState] = useState(null)
  const [chat, setChat] = useState(null)
  const channelRef = useRef(null)
  const pendingRef = useRef(new Map()) // id -> {resolve, timer}
  const lastSyncRef = useRef(0)
  const sayIdRef = useRef(0)
  const keyRef = useRef(null)
  const mapRef = useRef(onMap)
  const trackedRef = useRef(null)
  mapRef.current = onMap
  keyRef.current ??= `phone-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`

  const track = useCallback((ch) => {
    const map = Boolean(mapRef.current)
    if (trackedRef.current === map) return
    trackedRef.current = map
    ch.track({ kind: 'phone', map }).catch((e) => logger.warn('companion track:', e))
  }, [])

  useEffect(() => {
    if (!enabled || !userId || !visible) return undefined
    setStatus('connecting')
    trackedRef.current = null
    const ch = supabase.channel(channelName(userId), {
      config: { private: true, broadcast: { self: false, ack: false }, presence: { key: keyRef.current } },
    })
    ch.on('broadcast', { event: 'state' }, ({ payload }) => {
      const s = readLiveState(payload)
      if (s) setState({ ...s, at: Date.now() })
    })
      .on('broadcast', { event: 'chat' }, ({ payload }) => {
        const c = readChat(payload)
        if (c) setChat((cur) => mergeChat(cur, c))
      })
      .on('broadcast', { event: 'said' }, ({ payload }) => {
        const said = readSaid(payload)
        const waiting = said && pendingRef.current.get(said.id)
        if (!waiting) return
        clearTimeout(waiting.timer)
        pendingRef.current.delete(said.id)
        waiting.resolve({ ok: said.ok, why: said.why })
      })
      .on('presence', { event: 'sync' }, () => setGame(gameInChannel(ch.presenceState())))
      .subscribe((st, err) => {
        if (st === 'SUBSCRIBED') {
          setStatus('on')
          track(ch)
        } else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') {
          // Sin 0009 aplicada o sin sesión: lo en vivo no está, el resto anda igual.
          setStatus('error')
          if (err) logger.warn('companion channel:', err.message || err)
        } else if (st === 'CLOSED') {
          setStatus('off')
        }
      })
    channelRef.current = ch
    const pending = pendingRef.current
    return () => {
      channelRef.current = null
      setStatus('off')
      setGame(null)
      setState(null)
      for (const [, w] of pending) {
        clearTimeout(w.timer)
        w.resolve({ ok: false, why: 'offline' })
      }
      pending.clear()
      lastSyncRef.current = 0
      supabase.removeChannel(ch)
    }
  }, [enabled, userId, visible, track])

  // El chat guardado del juego: al entrar al canal y cada vez que aparece el juego (se abrió o
  // volvió a entrar al mundo). Lo nuevo llega solo mientras el juego ve al celular.
  const gameKey = game ? `${game.char}|${game.name}` : ''
  useEffect(() => {
    const ch = channelRef.current
    if (status !== 'on' || !ch || !gameKey) return undefined
    const wait = Math.max(0, lastSyncRef.current + SYNC_GAP_MS - Date.now())
    const id = setTimeout(() => {
      lastSyncRef.current = Date.now()
      ch.send({ type: 'broadcast', event: 'sync', payload: {} }).catch((e) => logger.warn('companion sync:', e))
    }, wait)
    return () => clearTimeout(id)
  }, [status, gameKey])

  // Cambió la pantalla (mapa sí / no): se lo cuenta al juego, sin apuro.
  useEffect(() => {
    const ch = channelRef.current
    if (status !== 'on' || !ch) return undefined
    const id = setTimeout(() => track(ch), TRACK_DELAY_MS)
    return () => clearTimeout(id)
  }, [onMap, status, track])

  const sendMarker = useCallback((cmd) => {
    const ch = channelRef.current
    if (!ch) return false
    ch.send({ type: 'broadcast', event: 'marker', payload: cmd }).catch((e) => logger.warn('companion marker:', e))
    return true
  }, [])

  /** Escribe en el chat de la partida: General (to vacío) o un susurro. Lo manda el juego. */
  const say = useCallback((body, to = '') => {
    const problem = sayProblem(body)
    if (problem) return Promise.resolve({ ok: false, why: problem })
    const ch = channelRef.current
    if (!ch) return Promise.resolve({ ok: false, why: 'offline' })
    sayIdRef.current += 1
    const id = `${keyRef.current.slice(-6)}-${sayIdRef.current}`
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        pendingRef.current.delete(id)
        resolve({ ok: false, why: 'timeout' })
      }, SAY_TIMEOUT_MS)
      pendingRef.current.set(id, { resolve, timer })
      ch.send({ type: 'broadcast', event: 'say', payload: sayCommand(id, body, to) }).catch((e) => {
        logger.warn('companion say:', e)
        clearTimeout(timer)
        pendingRef.current.delete(id)
        resolve({ ok: false, why: 'offline' })
      })
    })
  }, [])

  return { status, game, state, sendMarker, chat, say }
}
