import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faUserMinus, faRotateRight, faBan } from '@fortawesome/free-solid-svg-icons'
import { useAuthContext } from '../../hooks/useAuthContext'
import { friendsApi } from '../../lib/database'
import { MAX_USERNAME, POLL_MS, friendStatus, friendZone, isPlaying } from '../../lib/friends'
import Modal from '../Modal/Modal'
import logger from '../../utils/logger'
import './Friends.css'

// Los nombres de las zonas del juego por idioma (public/companion-data/zonas.json, lo arma
// scripts/companion_data.py): el juego manda la zona de cada amigo en inglés ("City").
let zoneNamesCache = null
const loadZoneNames = () => {
  zoneNamesCache ??= fetch('/companion-data/zonas.json')
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
  return zoneNamesCache
}

// La misma lista de amigos que el juego (ventana J y selección de personaje): ver lib/friends.js.
const Friends = () => {
  const { t, i18n } = useTranslation()
  const { user } = useAuthContext()
  const [state, setState] = useState(null)
  // loading | ready | error (sin lista todavía) | unavailable (la base no tiene las funciones)
  const [status, setStatus] = useState('loading')
  const [refreshFailed, setRefreshFailed] = useState(false)
  const [name, setName] = useState('')
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState('')
  const [confirmRemove, setConfirmRemove] = useState(null)
  const [confirmBlock, setConfirmBlock] = useState(null)
  const [zoneNames, setZoneNames] = useState({})
  // El juego solo tiene español e inglés: el alemán ve las zonas en inglés.
  const zoneLang = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('es') ? 'es' : 'en'
  const inFlight = useRef(false)
  const again = useRef(false)

  // Pide la lista. Si ya hay un pedido en camino, se repite al terminar (para que una acción
  // se vea enseguida aunque coincida con el refresco automático).
  const refresh = useCallback(async () => {
    if (inFlight.current) {
      again.current = true
      return
    }
    inFlight.current = true
    do {
      again.current = false
      const res = await friendsApi.getState()
      if (res.unavailable) {
        setStatus('unavailable')
      } else if (res.error) {
        logger.error('Error loading friends:', res.error)
        setRefreshFailed(true)
        setStatus((s) => (s === 'ready' ? 'ready' : 'error'))
      } else {
        setState(res.state)
        setRefreshFailed(false)
        setStatus('ready')
      }
    } while (again.current)
    inFlight.current = false
  }, [])

  // Cada 30 s mientras la pestaña se ve, y apenas vuelve a verse.
  useEffect(() => {
    if (!user) return undefined
    refresh()
    const visible = () => document.visibilityState === 'visible'
    const id = setInterval(() => { if (visible()) refresh() }, POLL_MS)
    const onVisibility = () => { if (visible()) refresh() }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [user, refresh])

  const run = async (key, action) => {
    setBusy(key)
    setNotice(null)
    const res = await action()
    setBusy('')
    if (res.unavailable) setStatus('unavailable')
    if (res.error) logger.error('Friends action failed:', res.error)
    setNotice(res.message)
    if (!res.error) await refresh()
    return res
  }

  const handleAdd = async (e) => {
    e.preventDefault()
    const res = await run('add', () => friendsApi.sendRequest(name))
    if (res.code === 'sent' || res.code === 'accepted' || res.code === 'already') setName('')
  }

  const handleRemove = async () => {
    const username = confirmRemove
    setConfirmRemove(null)
    await run(`remove:${username}`, () => friendsApi.remove(username))
  }

  const handleBlock = async () => {
    const username = confirmBlock
    setConfirmBlock(null)
    await run(`block:${username}`, () => friendsApi.block(username))
  }

  useEffect(() => {
    let alive = true
    loadZoneNames().then((all) => { if (alive) setZoneNames(all?.[zoneLang] ?? {}) })
    return () => { alive = false }
  }, [zoneLang])

  const handleDismiss = async (username) => {
    setState((s) => (s ? { ...s, invites: s.invites.filter((i) => i.username !== username) } : s))
    const res = await friendsApi.dismissInvite(username)
    if (res.error) logger.error('Error dismissing invite:', res.error)
  }

  if (status === 'loading') {
    return (
      <div className="friends-container">
        <div className="friends-state"><p>{t('friends.loading')}</p></div>
      </div>
    )
  }

  if (status === 'unavailable') {
    return (
      <div className="friends-container">
        <div className="friends-state"><p>{t('friends.result.unavailable')}</p></div>
      </div>
    )
  }

  if (status === 'error' && !state) {
    return (
      <div className="friends-container">
        <div className="friends-state">
          <p>{t('friends.result.network')}</p>
          <button className="button-b" onClick={refresh}>{t('friends.retry')}</button>
        </div>
      </div>
    )
  }

  const friends = state?.friends ?? []
  const incoming = friends.filter((f) => f.kind === 'incoming')
  const outgoing = friends.filter((f) => f.kind === 'outgoing')
  const accepted = friends.filter((f) => f.kind === 'friend')
  const onlineCount = accepted.filter((f) => f.online).length
  const invites = state?.invites ?? []
  const blocked = state?.blocked ?? []
  const canBlock = state?.canBlock === true

  // "Jugando solo (Elanor, nivel 7) · Ciudad", como el juego.
  const statusText = (f) => {
    const s = friendStatus(f)
    const zone = friendZone(f)
    const text = t(s.key, s.params)
    return zone ? `${text} · ${zoneNames[zone] ?? zone}` : text
  }

  const dotClass = (f) => {
    if (isPlaying(f)) return 'friends-dot playing'
    return f.online ? 'friends-dot online' : 'friends-dot'
  }

  return (
    <div className="friends-container">
      {notice && (
        <div className={`message ${notice.tone} friends-notice`} role="status">
          {t(notice.key, notice.params)}
        </div>
      )}

      <section className="friends-section">
        <h3>{t('friends.addTitle')}</h3>
        <form className="friends-add" onSubmit={handleAdd}>
          <input
            className="input-field"
            type="text"
            value={name}
            maxLength={MAX_USERNAME}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('friends.usernamePlaceholder')}
            aria-label={t('friends.usernamePlaceholder')}
            autoComplete="off"
            spellCheck={false}
          />
          <button className="button-a" type="submit" disabled={busy === 'add'}>
            {busy === 'add' ? t('friends.sending') : t('friends.send')}
          </button>
        </form>
        {state?.me && (
          <p className="friends-me">
            {t('friends.yourUsername')} <strong translate="no">{state.me}</strong>
          </p>
        )}
      </section>

      {invites.length > 0 && (
        <section className="friends-section">
          <h3>{t('friends.invitesTitle')}</h3>
          <ul className="friends-list">
            {invites.map((i) => (
              <li key={`${i.username}|${i.createdAt}`} className="friends-row">
                <div className="friends-who">
                  <span className="friends-name">{t('friends.inviteText', { name: i.username })}</span>
                  <span className="friends-status">{t('friends.inviteHint')}</span>
                </div>
                <div className="friends-actions">
                  <button className="button-b friends-btn" onClick={() => handleDismiss(i.username)}>
                    {t('friends.dismiss')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {incoming.length > 0 && (
        <section className="friends-section">
          <h3>{t('friends.incomingTitle', { count: incoming.length })}</h3>
          <ul className="friends-list">
            {incoming.map((f) => (
              <li key={f.username} className="friends-row">
                <div className="friends-who">
                  <span className="friends-name" translate="no">{f.username}</span>
                  <span className="friends-status">{statusText(f)}</span>
                </div>
                <div className="friends-actions">
                  <button
                    className="button-a friends-btn"
                    disabled={busy !== ''}
                    onClick={() => run(`accept:${f.username}`, () => friendsApi.accept(f.username))}
                  >
                    {t('friends.accept')}
                  </button>
                  <button
                    className="button-b friends-btn"
                    disabled={busy !== ''}
                    onClick={() => run(`decline:${f.username}`, () => friendsApi.decline(f.username))}
                  >
                    {t('friends.decline')}
                  </button>
                  {canBlock && (
                    <button
                      className="friends-icon-btn"
                      disabled={busy !== ''}
                      onClick={() => setConfirmBlock(f.username)}
                      title={t('friends.block')}
                      aria-label={`${t('friends.block')}: ${f.username}`}
                    >
                      <FontAwesomeIcon icon={faBan} />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="friends-section">
        <div className="friends-section-head">
          <h3>{t('friends.listTitle')}</h3>
          {accepted.length > 0 && (
            <span className="friends-count">{t('friends.onlineCount', { online: onlineCount, count: accepted.length })}</span>
          )}
        </div>
        {accepted.length === 0 ? (
          <p className="friends-empty">{t('friends.empty')}</p>
        ) : (
          <ul className="friends-list">
            {accepted.map((f) => (
              <li key={f.username} className={`friends-row${f.online ? '' : ' offline'}`}>
                <span className={dotClass(f)} aria-hidden="true" />
                <div className="friends-who">
                  <span className="friends-name" translate="no">{f.username}</span>
                  <span className="friends-status">{statusText(f)}</span>
                </div>
                <div className="friends-actions">
                  {canBlock && (
                    <button
                      className="friends-icon-btn"
                      disabled={busy !== ''}
                      onClick={() => setConfirmBlock(f.username)}
                      title={t('friends.block')}
                      aria-label={`${t('friends.block')}: ${f.username}`}
                    >
                      <FontAwesomeIcon icon={faBan} />
                    </button>
                  )}
                  <button
                    className="friends-icon-btn"
                    disabled={busy !== ''}
                    onClick={() => setConfirmRemove(f.username)}
                    title={t('friends.remove')}
                    aria-label={`${t('friends.remove')}: ${f.username}`}
                  >
                    <FontAwesomeIcon icon={faUserMinus} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {outgoing.length > 0 && (
        <section className="friends-section">
          <h3>{t('friends.outgoingTitle', { count: outgoing.length })}</h3>
          <ul className="friends-list">
            {outgoing.map((f) => (
              <li key={f.username} className="friends-row">
                <div className="friends-who">
                  <span className="friends-name" translate="no">{f.username}</span>
                  <span className="friends-status">{statusText(f)}</span>
                </div>
                <div className="friends-actions">
                  <button
                    className="button-b friends-btn"
                    disabled={busy !== ''}
                    onClick={() => run(`cancel:${f.username}`, () => friendsApi.remove(f.username))}
                  >
                    {t('friends.cancelRequest')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {canBlock && blocked.length > 0 && (
        <section className="friends-section">
          <h3>{t('friends.blockedTitle', { count: blocked.length })}</h3>
          <ul className="friends-list">
            {blocked.map((username) => (
              <li key={username} className="friends-row offline">
                <div className="friends-who">
                  <span className="friends-name" translate="no">{username}</span>
                  <span className="friends-status">{t('friends.blockedStatus')}</span>
                </div>
                <div className="friends-actions">
                  <button
                    className="button-b friends-btn"
                    disabled={busy !== ''}
                    onClick={() => run(`unblock:${username}`, () => friendsApi.unblock(username))}
                  >
                    {t('friends.unblock')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="friends-footnote">
        {refreshFailed ? t('friends.refreshFailed') : t('friends.autoRefresh')}
        <button className="friends-refresh" onClick={refresh}>
          <FontAwesomeIcon icon={faRotateRight} /> {t('friends.refresh')}
        </button>
      </p>

      <Modal
        isOpen={confirmRemove !== null}
        onClose={() => setConfirmRemove(null)}
        onConfirm={handleRemove}
        title={t('friends.removeTitle')}
        message={t('friends.removeMessage', { name: confirmRemove ?? '' })}
        type="confirm"
        variant="danger"
        confirmText={t('friends.removeConfirm')}
      />

      <Modal
        isOpen={confirmBlock !== null}
        onClose={() => setConfirmBlock(null)}
        onConfirm={handleBlock}
        title={t('friends.blockTitle')}
        message={t('friends.blockMessage', { name: confirmBlock ?? '' })}
        type="confirm"
        variant="danger"
        confirmText={t('friends.blockConfirm')}
      />
    </div>
  )
}

export default Friends
