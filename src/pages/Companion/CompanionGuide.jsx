import React, { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faLocationDot, faCircleCheck, faArrowUpRightFromSquare, faCalendarDays } from '@fortawesome/free-solid-svg-icons'
import { sourceText, inSeason, nextSeasonStart, formatDuration } from '../../lib/companion'
import { wikiUrl } from '../../utils/helpers'
import { ItemIcon } from './parts'

// Los eventos del juego (fase 4; hoy Papá Noel): cuándo son y, con el juego abierto en el Mundo,
// cuándo pasa el próximo (`santa`: {at: ms, secs} del estado en vivo).
const Events = ({ events, santa }) => {
  const { t, i18n } = useTranslation()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), santa ? 1000 : 60000)
    return () => clearInterval(id)
  }, [santa])
  const today = new Date(now)
  const dayMonth = (md) => new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long' }).format(new Date(2000, md[0] - 1, md[1]))
  const clock = (ms) => new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' }).format(new Date(ms))
  return (
    <section className="cmp-card">
      <h3 className="cmp-h3"><FontAwesomeIcon icon={faCalendarDays} /> {t('companion.events.title')}</h3>
      {events.map((ev) => {
        const on = inSeason(ev, today)
        let next = null
        if (on && ev.id === 'santa' && santa) {
          if (now < santa.at) next = t('companion.events.next', { time: formatDuration((santa.at - now) / 1000), clock: clock(santa.at) })
          else if (now < santa.at + santa.secs * 1000) next = t('companion.events.now')
        }
        return (
          <article key={ev.id} className="cmp-quest">
            <h4>{ev.n}</h4>
            <p className="cmp-note">{t('companion.events.dates', { from: dayMonth(ev.from), to: dayMonth(ev.to) })}</p>
            <p className="cmp-muted">{ev.x}</p>
            {on ? (
              <p className="cmp-good">{next ?? (ev.id === 'santa' ? t('companion.events.onLiveHint') : t('companion.events.on'))}</p>
            ) : (
              <p className="cmp-note">{t('companion.events.back', { date: new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }).format(nextSeasonStart(ev, today)) })}</p>
            )}
          </article>
        )
      })}
    </section>
  )
}

// Misiones (las del personaje), "¿dónde consigo...?", eventos, recetas y controles.
const CompanionGuide = ({ game, character, onOpenItem, onShowNpc, santa = null }) => {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const events = game.events ?? []
  // En temporada, arriba de todo; si no, más abajo.
  const eventsNow = events.some((ev) => inSeason(ev, new Date()))
  const eventsCard = events.length > 0 ? <Events events={events} santa={santa} /> : null

  const found = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (q.length < 2) return []
    return Object.entries(game.items)
      .filter(([, it]) => it.n.toLowerCase().includes(q))
      .sort(([, a], [, b]) => a.n.localeCompare(b.n))
      .slice(0, 12)
  }, [game, query])

  const { current, done } = character.quests
  const busy = new Set([...current.map((q) => q.id), ...done])
  const others = Object.entries(game.quests)
    .filter(([id]) => !busy.has(id))
    .sort(([, a], [, b]) => a.req - b.req || a.o - b.o)

  const npcButton = (npcId) => {
    const npc = game.npcs[npcId]
    if (!npc) return null
    return (
      <button type="button" className="cmp-link" onClick={() => onShowNpc(npcId)}>
        <FontAwesomeIcon icon={faLocationDot} /> {t('companion.guide.showNpc', { name: npc.n })}
      </button>
    )
  }

  return (
    <div className="cmp-view cmp-view--cols">
      {eventsNow && eventsCard}
      <section className="cmp-card">
        <h3 className="cmp-h3">{t('companion.guide.where')}</h3>
        <input type="search" className="input-field cmp-search" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder={t('companion.guide.wherePlaceholder')} aria-label={t('companion.guide.where')} />
        {found.length > 0 && (
          <ul className="cmp-found">
            {found.map(([id, it]) => (
              <li key={id}>
                <button type="button" onClick={() => onOpenItem(id)}>
                  <ItemIcon game={game} id={id} rarity={it.r} size={36} />
                  <span>
                    <b>{it.n}</b>
                    <small>{it.src.length > 0 ? sourceText(t, it.src[0]) : t(`companion.type.${it.t}`)}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {query.trim().length >= 2 && found.length === 0 && <p className="cmp-muted">{t('companion.guide.nothing')}</p>}
      </section>

      <section className="cmp-card">
        <h3 className="cmp-h3">{t('companion.guide.active')}</h3>
        {current.length === 0 && <p className="cmp-muted">{t('companion.guide.noActive')}</p>}
        {current.map((cq) => {
          const q = game.quests[cq.id]
          if (!q) return null
          return (
            <article key={cq.id} className="cmp-quest">
              <h4>{q.t}</h4>
              {cq.state === 'ready' ? (
                <p className="cmp-good"><FontAwesomeIcon icon={faCircleCheck} /> {t('companion.guide.ready', { name: game.npcs[q.npc]?.n ?? q.npc })}</p>
              ) : (
                <ul className="cmp-list">
                  {q.obj.map((o, i) => (
                    <li key={i}>{o.x} <b>{Math.min(cq.progress[i] ?? 0, o.c)} / {o.c}</b></li>
                  ))}
                </ul>
              )}
              <p className="cmp-muted">{t('companion.guide.reward', { xp: q.xp, gold: q.gold })}{q.ch.length > 0 && ` · ${t('companion.guide.choice', { count: q.ch.length })}`}</p>
              {npcButton(q.npc)}
            </article>
          )
        })}
      </section>

      {others.length > 0 && (
        <section className="cmp-card">
          <h3 className="cmp-h3">{t('companion.guide.others')}</h3>
          <ul className="cmp-others">
            {others.map(([id, q]) => (
              <li key={id} className={q.req > character.level ? 'is-locked' : ''}>
                <span><b>{q.t}</b> <small>{t('companion.guide.from', { name: game.npcs[q.npc]?.n ?? q.npc, level: q.req })}</small></span>
                {npcButton(q.npc)}
              </li>
            ))}
          </ul>
          <p className="cmp-note">{t('companion.guide.done', { count: done.length })}</p>
        </section>
      )}

      {!eventsNow && eventsCard}

      <section className="cmp-card">
        <h3 className="cmp-h3">{t('companion.guide.recipes')}</h3>
        {Object.entries(game.recipes).map(([sid, st]) => (
          <details key={sid} className="cmp-details">
            <summary>{st.n} <small>{st.r.length}</small></summary>
            <ul className="cmp-recipes">
              {st.r.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => onOpenItem(r.out)}>
                    <ItemIcon game={game} id={r.out} rarity={game.items[r.out]?.r ?? 0} qty={r.q} size={32} />
                  </button>
                  <span>
                    <b>{game.items[r.out]?.n ?? r.out}</b>
                    <small>{r.in.map((i) => `${i.q} × ${game.items[i.i]?.n ?? i.i}`).join(' + ')} · {t('companion.guide.seconds', { s: r.s })}</small>
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </section>

      <section className="cmp-card">
        <h3 className="cmp-h3">{t('companion.guide.controls')}</h3>
        {game.controls.map((g) => (
          <details key={g.t} className="cmp-details">
            <summary>{g.t}</summary>
            <dl className="cmp-keys">
              {g.a.map((a) => <div key={a.n}><dt><kbd>{a.k}</kbd></dt><dd>{a.n}</dd></div>)}
            </dl>
          </details>
        ))}
      </section>

      <a className="cmp-link cmp-center cmp-wide" href={wikiUrl()} target="_blank" rel="noopener noreferrer">
        {t('companion.guide.wiki')} <FontAwesomeIcon icon={faArrowUpRightFromSquare} />
      </a>
    </div>
  )
}

export default CompanionGuide
