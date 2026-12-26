import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faMap, faSuitcase, faUser, faUserGroup, faComments, faSpider, faBookOpen, faRotateRight, faArrowLeft } from '@fortawesome/free-solid-svg-icons'
import { useAuthContext } from '../../hooks/useAuthContext'
import { getCompanionCharacters } from '../../lib/database'
import { useFriendsNews } from '../../hooks/useFriendsNews'
import { useCompanionLive } from '../../hooks/useCompanionLive'
import { readCharacter } from '../../lib/companion'
import { liveFor, withLive } from '../../lib/companionLive'
import { langPath, withNext, SUPPORTED_LANGS } from '../../utils/helpers'
import logger from '../../utils/logger'
import { ItemSheet } from './parts'
import CompanionMap from './CompanionMap'
import CompanionBag from './CompanionBag'
import CompanionCharacter from './CompanionCharacter'
import CompanionAtlas from './CompanionAtlas'
import CompanionGuide from './CompanionGuide'
import CompanionChat from './CompanionChat'
import Friends from '../../Components/Friends/Friends'
import './Companion.css'

// El companion para el celular (como el de FFXIV): el personaje como lo guardó el juego y, con el
// juego abierto, en vivo (mapa, vida, maná, marcador) por el canal de Realtime de la cuenta
// (hooks/useCompanionLive.js, lib/companionLive.js), con el chat de la partida (fase 4). Las
// acciones del inventario, más adelante.
// Ver la propuesta en el repo del juego / lib/companion.js.

const TABS = [
  { id: 'map', icon: faMap },
  { id: 'bag', icon: faSuitcase },
  { id: 'char', icon: faUser },
  { id: 'friends', icon: faUserGroup },
  { id: 'chat', icon: faComments },
  { id: 'atlas', icon: faSpider },
  { id: 'guide', icon: faBookOpen },
]
const REFRESH_MS = 60000
const PICK_KEY = 'companion.character'
// Hasta dónde leyó el chat de la partida ({run, id}): en la sesión de la pestaña, para que al
// recargar no vuelva a contar como nuevo lo ya leído.
const CHAT_SEEN_KEY = 'companion.chatSeen'
const readChatSeen = () => {
  try {
    const v = JSON.parse(sessionStorage.getItem(CHAT_SEEN_KEY) || 'null')
    return v && typeof v.run === 'string' && Number.isFinite(v.id) ? v : { run: '', id: 0 }
  } catch {
    return { run: '', id: 0 }
  }
}

// Los datos del juego (public/companion-data, de scripts/companion_data.py). Sin alemán: en.
const gameCache = {}
const loadGame = (lang) => {
  const file = lang === 'es' ? 'es' : 'en'
  gameCache[file] ??= fetch(`/companion-data/${file}.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.json()
    })
    .catch((e) => {
      delete gameCache[file]
      throw e
    })
  return gameCache[file]
}

const readPick = () => {
  try {
    return localStorage.getItem(PICK_KEY) || ''
  } catch {
    return ''
  }
}

// "hace 5 minutos", en el idioma de la página.
const useAgo = (iso, lang) => {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(id)
  }, [])
  const at = Date.parse(iso)
  if (!Number.isFinite(at)) return '—'
  const s = Math.round((at - now) / 1000)
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' })
  const abs = Math.abs(s)
  if (abs < 60) return rtf.format(abs < 10 ? 0 : s, 'second')
  if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour')
  return rtf.format(Math.round(s / 86400), 'day')
}

/**
 * Para «Agregar a la pantalla de inicio»: el manifest de su idioma (public/companion-app/) y lo que
 * pide el iPhone. Solo mientras está abierto el companion: el resto de la web no se instala.
 * Devuelve la limpieza para el efecto.
 */
const installTags = (lang) => {
  const tags = [
    ['link', { rel: 'manifest', href: `/companion-app/${lang}.webmanifest` }],
    ['link', { rel: 'apple-touch-icon', href: '/companion-app/apple-touch-icon.png' }],
    ['meta', { name: 'mobile-web-app-capable', content: 'yes' }],
    ['meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }],
    ['meta', { name: 'apple-mobile-web-app-title', content: 'VR Companion' }],
    ['meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black' }],
  ].map(([tag, attrs]) => {
    const el = document.createElement(tag)
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
    el.dataset.companion = ''
    document.head.appendChild(el)
    return el
  })
  return () => tags.forEach((el) => el.remove())
}

const Companion = () => {
  const { t, i18n } = useTranslation()
  const { user, loading } = useAuthContext()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const here = location.pathname + location.search
  const lang = (i18n.resolvedLanguage || i18n.language || 'en').slice(0, 2)
  const [game, setGame] = useState(null)
  const [gameError, setGameError] = useState(false)
  const [rows, setRows] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [pick, setPick] = useState(readPick)
  const [focus, setFocus] = useState(null)
  const [sheet, setSheet] = useState(null) // {entry, where}

  const tab = TABS.some((x) => x.id === params.get('tab')) ? params.get('tab') : 'map'
  const setTab = useCallback((id) => {
    setParams(id === 'map' ? {} : { tab: id }, { replace: true })
  }, [setParams])

  // La conversación abierta va en la dirección (?tab=friends&with=ana): sirve como enlace directo
  // y el botón Atrás del celular vuelve a la lista.
  const navigate = useNavigate()
  const chatWith = tab === 'friends' ? params.get('with') || null : null
  const openedChat = useRef(false)
  const setChatWith = useCallback((username) => {
    if (username) {
      setParams({ tab: 'friends', with: username }, { replace: Boolean(chatWith) })
      if (!chatWith) openedChat.current = true
    } else if (openedChat.current) {
      openedChat.current = false
      navigate(-1)
    } else {
      setParams({ tab: 'friends' }, { replace: true })
    }
  }, [setParams, navigate, chatWith])

  useEffect(() => { document.title = t('companion.pageTitle') }, [t])
  useEffect(() => installTags(SUPPORTED_LANGS.includes(lang) ? lang : 'en'), [lang])

  useEffect(() => {
    let alive = true
    setGameError(false)
    loadGame(lang)
      .then((g) => { if (alive) setGame(g) })
      .catch((e) => {
        logger.error('Error loading companion data:', e)
        if (alive) setGameError(true)
      })
    return () => { alive = false }
  }, [lang])

  const refresh = useCallback(async () => {
    if (!user) return
    setRefreshing(true)
    const { data, error } = await getCompanionCharacters(user.id)
    setRefreshing(false)
    if (error) {
      setLoadError(true)
      return
    }
    setLoadError(false)
    setRows(data)
  }, [user])

  // Al entrar, cada minuto con la página a la vista y al volver a ella (el juego guarda solo).
  useEffect(() => {
    if (!user) return undefined
    refresh()
    const id = setInterval(() => { if (document.visibilityState === 'visible') refresh() }, REFRESH_MS)
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [user, refresh])

  // El elegido o, si no hay, el último que se jugó (como la selección de personaje del juego).
  const row = useMemo(() => {
    if (!rows?.length) return null
    return rows.find((r) => r.id === pick) ?? [...rows].sort((a, b) => String(b.last_played).localeCompare(String(a.last_played)))[0]
  }, [rows, pick])

  const saved = useMemo(() => (row && game ? readCharacter(row, game) : null), [row, game])
  // En vivo: el juego abierto con este personaje (y un estado reciente).
  const live = useCompanionLive({ userId: user?.id, enabled: Boolean(user && saved), onMap: tab === 'map' })
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (live.status !== 'on') return undefined
    const id = setInterval(() => setNow(Date.now()), 2000)
    return () => clearInterval(id)
  }, [live.status])
  const isLive = Boolean(saved && liveFor(live.state, saved.id, Math.max(now, live.state?.at ?? 0)))
  const character = useMemo(() => (isLive ? withLive(saved, live.state) : saved), [isLive, saved, live.state])
  // El juego se fue del canal: guarda al salir, así que lo guardado es lo más nuevo.
  const wasPlaying = useRef(false)
  useEffect(() => {
    if (live.game) {
      wasPlaying.current = true
      return undefined
    }
    if (!wasPlaying.current) return undefined
    wasPlaying.current = false
    const id = setTimeout(refresh, 3000)
    return () => clearTimeout(id)
  }, [live.game, refresh])
  // Jugando con otro personaje de la cuenta: se ofrece cambiar.
  const playingOther = !isLive && live.game && saved && live.game.char !== saved.id && rows?.some((r) => r.id === live.game.char)
    ? live.game : null
  // Pedidos de amistad y mensajes sin leer (el mismo número que el menú de la web).
  const news = useFriendsNews(Boolean(user && character))
  // Lo nuevo del chat de la partida mientras se mira otra pestaña (lo propio y los avisos no).
  const [chatSeen, setChatSeen] = useState(readChatSeen)
  const chatLines = live.chat?.lines
  const chatLast = chatLines?.length ? chatLines[chatLines.length - 1].id : 0
  useEffect(() => {
    if (tab !== 'chat' || !live.chat) return
    const seen = { run: live.chat.run, id: chatLast }
    setChatSeen(seen)
    try {
      sessionStorage.setItem(CHAT_SEEN_KEY, JSON.stringify(seen))
    } catch {
      // sin almacenamiento: vale para esta visita
    }
  }, [tab, live.chat, chatLast])
  const chatNews = tab === 'chat' || !chatLines ? 0 : chatLines
    .filter((l) => !l.mine && !l.sys && (live.chat.run !== chatSeen.run || l.id > chatSeen.id)).length
  const ago = useAgo(row?.last_played, lang)

  const choose = (id) => {
    setPick(id)
    try {
      localStorage.setItem(PICK_KEY, id)
    } catch {
      // sin almacenamiento: vale para esta visita
    }
  }

  const openItem = useCallback((entry, where = '') => setSheet({ entry, where }), [])
  const showNpc = useCallback((id) => {
    setFocus({ kind: 'npc', id })
    setTab('map')
  }, [setTab])
  const focusDone = useCallback(() => setFocus(null), [])

  const message = (title, text, extra = null) => (
    <div className="cmp-message">
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {extra}
    </div>
  )

  let body
  if (loading || (user && rows === null && !loadError)) {
    body = message(t('companion.loading'))
  } else if (!user) {
    body = message(t('companion.signIn.title'), t('companion.signIn.text'), (
      <div className="cmp-actions">
        <Link className="button-a" to={withNext(langPath('/login'), here)}>{t('companion.signIn.login')}</Link>
        <Link className="button-b" to={withNext(langPath('/register'), here)}>{t('companion.signIn.register')}</Link>
      </div>
    ))
  } else if (loadError && !rows) {
    body = message(t('companion.error.title'), t('companion.error.characters'), (
      <button type="button" className="button-a" onClick={refresh}>{t('companion.retry')}</button>
    ))
  } else if (gameError) {
    body = message(t('companion.error.title'), t('companion.error.data'), (
      <button type="button" className="button-a" onClick={() => { setGameError(false); loadGame(lang).then(setGame).catch(() => setGameError(true)) }}>{t('companion.retry')}</button>
    ))
  } else if (rows.length === 0) {
    body = message(t('companion.noCharacters.title'), t('companion.noCharacters.text'))
  } else if (!character) {
    body = message(t('companion.loading'))
  } else if (tab === 'map') {
    body = (
      <CompanionMap key={character.id} game={game} character={character} ago={ago} focus={focus} onFocusDone={focusDone}
        live={isLive ? live.state : null} onMarker={isLive ? live.sendMarker : null} />
    )
  } else if (tab === 'bag') {
    body = <CompanionBag game={game} character={character} onOpen={openItem} />
  } else if (tab === 'char') {
    body = <CompanionCharacter game={game} character={character} ago={ago} live={isLive} />
  } else if (tab === 'friends') {
    // La misma lista que el perfil y el juego (ventana J): agregar, aceptar, rechazar, borrar.
    body = <div className="cmp-view cmp-friends-tab"><Friends chatWith={chatWith} onChatChange={setChatWith} /></div>
  } else if (tab === 'chat') {
    body = (
      <CompanionChat game={game} status={live.status} gameOn={Boolean(live.game)} chat={live.chat} say={live.say}
        onOpenItem={(id) => openItem(id)} />
    )
  } else if (tab === 'atlas') {
    body = <CompanionAtlas game={game} character={character} onOpenItem={(id) => openItem(id)} />
  } else {
    body = (
      <CompanionGuide game={game} character={character} onOpenItem={(id) => openItem(id)} onShowNpc={showNpc}
        santa={isLive ? live.state?.santa ?? null : null} />
    )
  }

  return (
    <div className={`cmp-app${character ? ' has-nav' : ''}`} data-tab={tab}>
      <header className="cmp-appbar">
        <Link className="icon-btn cmp-icon-btn" to={langPath('/')} aria-label={t('companion.backToSite')}>
          <FontAwesomeIcon icon={faArrowLeft} />
        </Link>
        <div className="cmp-who">
          {character ? (
            rows.length > 1 ? (
              <select className="select-field" value={row.id} onChange={(e) => choose(e.target.value)} aria-label={t('companion.pickCharacter')}>
                {rows.map((r) => <option key={r.id} value={r.id}>{r.player_name} · {t('companion.char.level', { level: r.level })}</option>)}
              </select>
            ) : (
              <b>{character.name} <small>{t('companion.char.level', { level: character.level })}</small></b>
            )
          ) : (
            <b>{t('companion.title')}</b>
          )}
          {character && isLive && (
            <small className="cmp-saved cmp-live-line"><span className="cmp-live-dot" /> {t('companion.live.on')}</small>
          )}
          {character && !isLive && playingOther && (
            <button type="button" className="cmp-saved cmp-live-switch" onClick={() => choose(playingOther.char)}>
              <span className="cmp-live-dot" /> {t('companion.live.playingOther', { name: playingOther.name })}
            </button>
          )}
          {character && !isLive && !playingOther && (
            <small className="cmp-saved">{t('companion.savedAgo', { ago })}{loadError ? ` · ${t('companion.error.offline')}` : ''}</small>
          )}
        </div>
        {user && (
          <button type="button" className={`icon-btn cmp-icon-btn${refreshing ? ' is-busy' : ''}`} onClick={refresh} disabled={refreshing} aria-label={t('companion.refresh')}>
            <FontAwesomeIcon icon={faRotateRight} />
          </button>
        )}
      </header>

      <main className="cmp-body">{body}</main>

      {character && (
        <nav className="cmp-tabbar" aria-label={t('companion.title')}>
          {TABS.map((x) => (
            <button key={x.id} type="button" className={tab === x.id ? 'is-on' : ''} aria-current={tab === x.id ? 'page' : undefined} onClick={() => setTab(x.id)}>
              <FontAwesomeIcon icon={x.icon} />
              <span>{t(`companion.tab.${x.id}`)}</span>
              {x.id === 'friends' && news > 0 && tab !== 'friends' && (
                <b className="count-badge cmp-badge" aria-label={t('companion.friendNews', { count: news })}>{news}</b>
              )}
              {x.id === 'chat' && chatNews > 0 && (
                <b className="count-badge cmp-badge" aria-label={t('companion.chatNews', { count: chatNews })}>{chatNews > 99 ? '99+' : chatNews}</b>
              )}
            </button>
          ))}
        </nav>
      )}

      {sheet && game && (
        <ItemSheet game={game} entry={sheet.entry} character={character} where={sheet.where} onClose={() => setSheet(null)} />
      )}
    </div>
  )
}

export default Companion
