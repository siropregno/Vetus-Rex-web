import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { channelName, gameInChannel, readLiveState } from '../lib/companionLive'
import logger from '../utils/logger'

// El canal en vivo del companion (ver lib/companionLive.js): el celular se une al canal privado
// de su cuenta, se anota con presencia {kind: 'phone', map} y recibe el estado del juego. Solo con
// la página a la vista: al ocultarla se va del canal y el juego deja de transmitir.
//
// Devuelve {status: 'off'|'connecting'|'on'|'error', game: {char, name}|null, state, sendMarker}.
// state es el último estado recibido con `at` (Date.now() al llegar).

// Realtime deja 5 anotaciones de presencia cada 30 s por cliente: cambiar de pestaña rápido no
// tiene que gastarlas.
const TRACK_DELAY_MS = 800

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
  const channelRef = useRef(null)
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
    return () => {
      channelRef.current = null
      setStatus('off')
      setGame(null)
      setState(null)
      supabase.removeChannel(ch)
    }
  }, [enabled, userId, visible, track])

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

  return { status, game, state, sendMarker }
}
