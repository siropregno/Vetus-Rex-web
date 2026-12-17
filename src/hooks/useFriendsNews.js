import { useEffect, useState } from 'react'
import { friendsApi } from '../lib/database'
import { POLL_MS, friendsNews } from '../lib/friends'

// El número de Amigos (pedidos recibidos + mensajes sin leer) del menú de la web y de la pestaña
// del companion. Un solo pedido a friends_state cada 30 s para todos los que lo muestran, solo
// mientras la página se ve. La lista de amigos avisa lo que acaba de leer con
// publishFriendsState, así el número baja enseguida.

const listeners = new Set()
let value = 0
let timer = null
let inFlight = false

const emit = (n) => {
  value = n
  for (const fn of listeners) fn(n)
}

export const publishFriendsState = (state) => {
  if (state) emit(friendsNews(state))
}

const load = async () => {
  if (inFlight || document.visibilityState !== 'visible') return
  inFlight = true
  try {
    const res = await friendsApi.getState()
    if (!res.error && !res.unavailable && listeners.size > 0) publishFriendsState(res.state)
  } finally {
    inFlight = false
  }
}

const start = () => {
  load()
  timer = setInterval(load, POLL_MS)
  document.addEventListener('visibilitychange', load)
}

const stop = () => {
  clearInterval(timer)
  timer = null
  document.removeEventListener('visibilitychange', load)
  value = 0
}

/** Las novedades de Amigos; 0 mientras `enabled` es falso (sin sesión). */
export const useFriendsNews = (enabled) => {
  const [count, setCount] = useState(value)
  useEffect(() => {
    if (!enabled) return undefined
    listeners.add(setCount)
    setCount(value)
    if (listeners.size === 1) start()
    return () => {
      listeners.delete(setCount)
      if (listeners.size === 0) stop()
    }
  }, [enabled])
  return enabled ? count : 0
}
