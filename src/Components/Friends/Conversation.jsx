import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faArrowLeft, faPaperPlane } from '@fortawesome/free-solid-svg-icons'
import { friendsApi } from '../../lib/database'
import { MAX_MESSAGE, MESSAGE_PAGE, MESSAGE_POLL_MS, cleanMessage, mergeMessages, sameUser } from '../../lib/friends'
import logger from '../../utils/logger'

const asDate = (iso) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

// Una conversación con un amigo (0008_direct_messages.sql): los últimos 50, lo nuevo cada 5 s
// mientras está abierta, y leída al abrirla. Los míos a la derecha. Sin "visto".
const Conversation = ({ username, status, onClose, onChanged }) => {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage || i18n.language || 'en'
  const [conv, setConv] = useState(null) // { username, canSend }
  const [messages, setMessages] = useState([])
  const [pending, setPending] = useState([]) // míos en camino: { key, body, sent }
  const [phase, setPhase] = useState('loading') // loading | ready | error
  const [more, setMore] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [text, setText] = useState('')
  const [notice, setNotice] = useState(null)
  const [sending, setSending] = useState(false)
  const logRef = useRef(null)
  const inputRef = useRef(null)
  const stick = useRef(true) // pegado abajo: lo nuevo se ve sin bajar a mano
  const keepFrom = useRef(null) // alto de la lista antes de sumar los anteriores
  const cursor = useRef(null) // messages_poll: desde dónde seguir
  const loadToken = useRef(0)
  // Avisarle a la lista (para los números) sin volver a cargar si cambia la función.
  const changed = useRef(onChanged)
  useEffect(() => { changed.current = onChanged }, [onChanged])

  const markRead = useCallback(async () => {
    const res = await friendsApi.markRead(username)
    if (res.error) logger.error('Error marking messages read:', res.error)
    changed.current?.()
  }, [username])

  const load = useCallback(async () => {
    const my = ++loadToken.current
    setPhase('loading')
    setNotice(null)
    stick.current = true
    // Primero desde dónde seguir y después la conversación: lo que llegue en el medio se repite
    // y se une por id, pero no se pierde.
    const start = await friendsApi.pollMessages(null)
    if (loadToken.current !== my) return
    cursor.current = start.poll ? start.poll.lastId : null
    const res = await friendsApi.conversation(username)
    if (loadToken.current !== my) return
    if (res.error) {
      logger.error('Error loading conversation:', res.error)
      setPhase('error')
      return
    }
    const c = res.conversation
    setConv({ username: c.username, canSend: c.canSend })
    setMessages(c.messages)
    setMore(c.messages.length >= MESSAGE_PAGE)
    setPhase('ready')
    if (c.username) markRead()
  }, [username, markRead])

  useEffect(() => {
    load()
  }, [load])

  // Lo nuevo cada 5 s con la página a la vista. Lo de otros amigos solo actualiza los números.
  useEffect(() => {
    if (phase !== 'ready' || !conv?.username) return undefined
    let alive = true
    let busy = false
    const tick = async () => {
      if (busy || document.visibilityState !== 'visible') return
      busy = true
      try {
        const res = await friendsApi.pollMessages(cursor.current)
        if (!alive || !res.poll) return
        cursor.current = res.poll.lastId
        const here = res.poll.messages.filter((m) => sameUser(m.from, username))
        if (here.length) {
          setMessages((cur) => mergeMessages(cur, here.map((m) => ({ id: m.id, mine: false, body: m.body, createdAt: m.createdAt }))))
          markRead()
        } else if (res.poll.messages.length) {
          changed.current?.()
        }
      } finally {
        busy = false
      }
    }
    const id = setInterval(tick, MESSAGE_POLL_MS)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [phase, conv?.username, username, markRead])

  // Abajo de todo al abrir y con lo nuevo (si ya estaba abajo); en el mismo lugar al sumar los
  // anteriores.
  useLayoutEffect(() => {
    const el = logRef.current
    if (!el) return
    if (keepFrom.current !== null) {
      el.scrollTop += el.scrollHeight - keepFrom.current
      keepFrom.current = null
    } else if (stick.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [messages, pending, phase])

  const onScroll = () => {
    const el = logRef.current
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48
  }

  const loadOlder = async () => {
    if (!messages.length || loadingOlder) return
    setLoadingOlder(true)
    const res = await friendsApi.conversation(username, messages[0].id)
    setLoadingOlder(false)
    if (!res.conversation) {
      if (res.error) logger.error('Error loading older messages:', res.error)
      return
    }
    keepFrom.current = logRef.current?.scrollHeight ?? null
    setMessages((cur) => mergeMessages(res.conversation.messages, cur))
    setMore(res.conversation.messages.length >= MESSAGE_PAGE)
  }

  const handleSend = async (e) => {
    e.preventDefault()
    const body = cleanMessage(text)
    if (!body || sending) return
    const key = `p${Date.now()}`
    setSending(true)
    setNotice(null)
    stick.current = true
    setPending((p) => [...p, { key, body, sent: false }])
    setText('')
    const res = await friendsApi.sendMessage(username, body)
    if (res.code === 'sent') {
      const fresh = await friendsApi.conversation(username)
      if (fresh.conversation) {
        setMessages((cur) => mergeMessages(cur, fresh.conversation.messages))
        setConv((c) => (c ? { ...c, canSend: fresh.conversation.canSend } : c))
        setPending((p) => p.filter((x) => x.key !== key))
      } else {
        // Salió, pero no se pudo traer de vuelta: queda como mandado.
        setPending((p) => p.map((x) => (x.key === key ? { ...x, sent: true } : x)))
      }
    } else {
      if (res.error) logger.error('Message send failed:', res.error)
      setPending((p) => p.filter((x) => x.key !== key))
      setText((cur) => cur || body)
      setNotice(res.message)
      if (res.code === 'not_friends') setConv((c) => (c ? { ...c, canSend: false } : c))
    }
    setSending(false)
    inputRef.current?.focus()
  }

  const timeOf = (d) => new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' }).format(d)
  const dayOf = (d) => {
    const today = new Date()
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
    if (dayKey(d) === dayKey(today)) return t('friends.chat.today')
    if (dayKey(d) === dayKey(yesterday)) return t('friends.chat.yesterday')
    const opts = { weekday: 'short', day: 'numeric', month: 'short' }
    if (d.getFullYear() !== today.getFullYear()) opts.year = 'numeric'
    return new Intl.DateTimeFormat(lang, opts).format(d)
  }

  const rows = []
  let lastDay = ''
  for (const m of messages) {
    const d = asDate(m.createdAt)
    if (d && dayKey(d) !== lastDay) {
      lastDay = dayKey(d)
      rows.push(<li key={`d${m.id}`} className="friends-chat-day">{dayOf(d)}</li>)
    }
    rows.push(
      <li key={m.id} className={`friends-msg${m.mine ? ' mine' : ''}`}>
        <span className="friends-msg-body">{m.body}</span>
        {d && <time dateTime={m.createdAt}>{timeOf(d)}</time>}
      </li>
    )
  }
  for (const p of pending) {
    rows.push(
      <li key={p.key} className={`friends-msg mine${p.sent ? '' : ' pending'}`}>
        <span className="friends-msg-body">{p.body}</span>
        {!p.sent && <time>{t('friends.chat.sending')}</time>}
      </li>
    )
  }

  const shown = conv?.username || username

  return (
    <section className="friends-chat" aria-label={t('friends.chat.title', { name: shown })}>
      <header className="friends-chat-head">
        <button type="button" className="friends-icon-btn friends-chat-back" onClick={onClose} title={t('friends.chat.back')} aria-label={t('friends.chat.back')}>
          <FontAwesomeIcon icon={faArrowLeft} />
        </button>
        <div className="friends-who">
          <span className="friends-name" translate="no">{shown}</span>
          {status && <span className="friends-status">{status}</span>}
        </div>
      </header>

      {phase === 'loading' && <p className="friends-chat-state">{t('friends.chat.loading')}</p>}
      {phase === 'error' && (
        <div className="friends-chat-state">
          <p>{t('friends.chat.loadFailed')}</p>
          <button type="button" className="button-b" onClick={load}>{t('friends.retry')}</button>
        </div>
      )}
      {phase === 'ready' && !conv?.username && <p className="friends-chat-state">{t('friends.chat.notFound')}</p>}
      {phase === 'ready' && conv?.username && (
        <>
          <div className="friends-chat-log" ref={logRef} onScroll={onScroll}>
            {more && (
              <button type="button" className="button-b friends-btn friends-chat-older" onClick={loadOlder} disabled={loadingOlder}>
                {loadingOlder ? t('friends.loading') : t('friends.chat.older')}
              </button>
            )}
            {rows.length === 0 ? (
              <p className="friends-chat-empty">{t('friends.chat.empty')}</p>
            ) : (
              <ol className="friends-chat-list" role="log" aria-live="polite">{rows}</ol>
            )}
          </div>
          {notice && (
            <div className={`message ${notice.tone} friends-chat-notice`} role="status">{t(notice.key, notice.params)}</div>
          )}
          {conv.canSend ? (
            <form className="friends-chat-form" onSubmit={handleSend}>
              <input
                ref={inputRef}
                className="input-field"
                type="text"
                value={text}
                maxLength={MAX_MESSAGE}
                onChange={(e) => setText(e.target.value)}
                placeholder={t('friends.chat.placeholder')}
                aria-label={t('friends.chat.placeholder')}
                autoComplete="off"
                enterKeyHint="send"
              />
              <span className={`friends-chat-count${text.length >= MAX_MESSAGE ? ' full' : ''}`} aria-hidden="true">
                {text.length}/{MAX_MESSAGE}
              </span>
              <button type="submit" className="button-a friends-chat-send" disabled={sending || !cleanMessage(text)} title={t('friends.chat.send')}>
                <FontAwesomeIcon icon={faPaperPlane} />
                <span>{t('friends.chat.send')}</span>
              </button>
            </form>
          ) : (
            <p className="friends-chat-readonly">{t('friends.chat.readOnly')}</p>
          )}
        </>
      )}
    </section>
  )
}

export default Conversation
