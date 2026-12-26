import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faPaperPlane, faReply } from '@fortawesome/free-solid-svg-icons'
import { chatPartner, chatPartners, chatSegments, GENERAL, MAX_SAY } from '../../lib/companionLive'

// El chat de la partida (fase 4): lo que ve el juego en General y los susurros, en vivo por el
// canal de la cuenta. Se escribe a General o se contesta un susurro; lo manda el juego, como si
// lo tipeara (sin comandos "/"). Solo con el juego abierto: no queda guardado en ningún lado.

const time = (t, lang) => (t ? new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' }).format(new Date(t)) : '')

const Line = ({ line, game, lang, onOpenItem, onReply }) => {
  const { t } = useTranslation()
  const partner = chatPartner(line.ch)
  const parts = chatSegments(line.text, line.links, game)
  const body = parts.map((p, i) => (p.item ? (
    <button key={i} type="button" className="cmp-chat-item" onClick={() => onOpenItem(p.item)}>{p.text}</button>
  ) : <React.Fragment key={i}>{p.text}</React.Fragment>))
  if (line.sys) {
    return <li className="cmp-chat-line is-sys"><time>{time(line.t, lang)}</time> <span>{body}</span></li>
  }
  let who
  if (partner) {
    who = line.mine ? t('companion.chat.to', { name: partner }) : t('companion.chat.from', { name: partner })
  } else {
    who = line.from
  }
  return (
    <li className={`cmp-chat-line${partner ? ' is-whisper' : ''}${line.mine ? ' is-mine' : ''}`}>
      <time>{time(line.t, lang)}</time>{' '}
      {line.gm && <b className="cmp-chat-gm">GM</b>}
      <b className="cmp-chat-who" translate="no">{who}:</b> <span>{body}</span>
      {partner && (
        <button type="button" className="cmp-chat-reply" onClick={() => onReply(partner)} aria-label={t('companion.chat.reply', { name: partner })}>
          <FontAwesomeIcon icon={faReply} />
        </button>
      )}
    </li>
  )
}

const CompanionChat = ({ game, status, gameOn, chat, say, onOpenItem }) => {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage || i18n.language || 'en'
  const lines = useMemo(() => chat?.lines ?? [], [chat])
  const partners = useMemo(() => chatPartners(lines), [lines])
  const [to, setTo] = useState(GENERAL)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState('')
  const logRef = useRef(null)
  const stuck = useRef(true)
  const inputRef = useRef(null)

  // Pegado abajo mientras el jugador no suba a leer lo anterior.
  const onScroll = () => {
    const el = logRef.current
    if (el) stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
  }
  useLayoutEffect(() => {
    const el = logRef.current
    if (el && stuck.current) el.scrollTop = el.scrollHeight
  }, [lines])

  // Un susurro que ya no está en la lista (otra corrida del juego): de vuelta a General.
  useEffect(() => {
    if (to !== GENERAL && !partners.includes(to)) setTo(GENERAL)
  }, [to, partners])

  const reply = (name) => {
    setTo(name)
    setProblem('')
    inputRef.current?.focus()
  }

  const send = async (e) => {
    e.preventDefault()
    if (sending) return
    setSending(true)
    setProblem('')
    const res = await say(draft, to === GENERAL ? '' : to)
    setSending(false)
    if (res.ok) {
      setDraft('')
      stuck.current = true
    } else {
      setProblem(res.why)
    }
  }

  let empty = null
  if (status === 'error') empty = t('companion.chat.unavailable')
  else if (status !== 'on') empty = t('companion.chat.connecting')
  else if (!gameOn) empty = t('companion.chat.noGame')
  else if (lines.length === 0) empty = t('companion.chat.empty')

  return (
    <div className="cmp-chat">
      <div ref={logRef} className="cmp-chat-log" onScroll={onScroll} aria-live="polite">
        {lines.length > 0 && (
          <ul>
            {lines.map((l) => <Line key={l.id} line={l} game={game} lang={lang} onOpenItem={onOpenItem} onReply={reply} />)}
          </ul>
        )}
        {empty && <p className="cmp-muted cmp-chat-empty">{empty}</p>}
      </div>
      <form className="cmp-chat-form" onSubmit={send}>
        {problem && <p className="cmp-warn" role="status">{t(`companion.chat.why.${problem}`)}</p>}
        <div className="cmp-chat-row">
          <select className="select-field" value={to} onChange={(e) => setTo(e.target.value)} aria-label={t('companion.chat.toLabel')} disabled={!gameOn}>
            <option value={GENERAL}>{t('companion.chat.general')}</option>
            {partners.map((p) => <option key={p} value={p}>{t('companion.chat.whisperTo', { name: p })}</option>)}
          </select>
          <input
            ref={inputRef}
            className="input-field"
            type="text"
            value={draft}
            maxLength={MAX_SAY}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={to === GENERAL ? t('companion.chat.placeholder') : t('companion.chat.placeholderWhisper', { name: to })}
            aria-label={t('companion.chat.placeholder')}
            disabled={!gameOn}
            autoComplete="off"
            enterKeyHint="send"
          />
          <button type="submit" className="icon-btn cmp-icon-btn" disabled={!gameOn || sending || !draft.trim()} aria-label={t('companion.chat.send')}>
            <FontAwesomeIcon icon={faPaperPlane} />
          </button>
        </div>
        <p className="cmp-note">{t('companion.chat.hint')}</p>
      </form>
    </div>
  )
}

export default CompanionChat
