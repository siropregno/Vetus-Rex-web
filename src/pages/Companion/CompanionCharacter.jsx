import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faHammer, faTrophy, faClock, faCircleCheck, faGift, faLock } from '@fortawesome/free-solid-svg-icons'
import { jobState, formatDuration, achievementProgress, achievementPoints, tierState } from '../../lib/companion'
import { Bar, ItemIcon } from './parts'

const ATTRS = ['strength', 'vitality', 'dexterity', 'intelligence', 'faith']

// Los encargos de las mesas. El juego los cuenta con la hora del servidor (unix UTC); el celular
// usa la suya, que en la práctica es la misma.
const Crafting = ({ game, jobs }) => {
  const { t } = useTranslation()
  const [now, setNow] = useState(() => Date.now() / 1000)
  const pending = jobs.some((j) => jobState(j, now).state !== 'ready')
  useEffect(() => {
    if (!pending) return undefined
    const id = setInterval(() => setNow(Date.now() / 1000), 1000)
    return () => clearInterval(id)
  }, [pending])

  return (
    <section className="cmp-card">
      <h3 className="cmp-h3"><FontAwesomeIcon icon={faHammer} /> {t('companion.char.crafting')}</h3>
      {jobs.length === 0 ? (
        <p className="cmp-muted">{t('companion.char.noJobs')}</p>
      ) : (
        <ul className="cmp-jobs">
          {jobs.map((job) => {
            const st = jobState(job, now)
            const item = game.items[job.item]
            return (
              <li key={job.id}>
                <ItemIcon game={game} id={job.item} rarity={item?.r ?? 0} qty={job.qty} size={36} />
                <div>
                  <b>{item?.n ?? job.item}</b>
                  <small>{game.recipes[job.station]?.n ?? job.station}</small>
                </div>
                <span className={`cmp-job cmp-job--${st.state}`}>
                  {st.state === 'ready' ? t('companion.char.ready') : st.state === 'queued' ? t('companion.char.queued', { time: formatDuration(st.left) }) : formatDuration(st.left)}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

// Logros (fase 4): los puntos, los escalones de la barra (se cobran en el juego) y cada logro con
// lo que lleva. Como la ventana de logros del juego (AchievementsWindow).
const Achievements = ({ game, character }) => {
  const { t, i18n } = useTranslation()
  const { groups, list, tiers } = game.ach
  const mine = character.achievements
  const points = achievementPoints(list, mine)
  const top = tiers.length ? tiers[tiers.length - 1].p : 0
  const done = list.filter((e) => mine.done[e.id] !== undefined).length
  const ready = tiers.filter((tier) => tierState(tier, points, mine) === 'ready').length
  const title = list.find((e) => e.id === mine.title && e.ti)?.ti
  const date = (unix) => new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(unix * 1000))
  const reward = (tier) => [
    t('companion.ach.gold', { count: tier.gold }),
    ...tier.it.map((it) => `${it.q > 1 ? `${it.q}× ` : ''}${game.items[it.i]?.n ?? it.i}`),
  ].join(' · ')

  return (
    <section className="cmp-card">
      <h3 className="cmp-h3"><FontAwesomeIcon icon={faTrophy} /> {t('companion.ach.title')}</h3>
      <p className="cmp-muted">{t('companion.ach.summary', { done, count: list.length, points })}{title ? ` · ${t('companion.ach.wearing', { title })}` : ''}</p>
      {top > 0 && <Bar kind="xp" value={Math.min(points, top)} max={top} label={t('companion.ach.points', { points, top })} />}
      {tiers.length > 0 && (
        <ul className="cmp-tiers">
          {tiers.map((tier) => {
            const st = tierState(tier, points, mine)
            return (
              <li key={tier.p} className={`is-${st}`} title={reward(tier)}>
                <FontAwesomeIcon icon={st === 'claimed' ? faCircleCheck : st === 'ready' ? faGift : faLock} />
                <b>{tier.p}</b>
                <small>{reward(tier)}</small>
              </li>
            )
          })}
        </ul>
      )}
      {ready > 0 && <p className="cmp-good">{t('companion.ach.ready', { count: ready })}</p>}
      {groups.map((g) => {
        const entries = list.filter((e) => e.g === g.id)
        if (!entries.length) return null
        return (
          <div key={g.id} className="cmp-ach-group">
            <h4 className="cmp-h4">{g.n}</h4>
            <ul className="cmp-achs">
              {entries.map((e) => {
                const when = mine.done[e.id]
                const p = achievementProgress(e, character)
                return (
                  <li key={e.id} className={when !== undefined ? 'is-done' : ''}>
                    <div>
                      <b>{e.n}</b>
                      <small>{e.x}{e.ti ? ` · ${t('companion.ach.gives', { title: e.ti })}` : ''}</small>
                    </div>
                    <span className="cmp-ach-state">
                      {when !== undefined ? (
                        <><FontAwesomeIcon icon={faCircleCheck} /> {when > 0 ? date(when) : t('companion.ach.done')}</>
                      ) : (
                        `${p.have} / ${p.need}`
                      )}
                      <em>{t('companion.ach.pts', { count: e.p })}</em>
                    </span>
                    {when === undefined && p.need > 1 && (
                      <span className="cmp-beast-bar"><span style={{ width: `${(p.have / p.need) * 100}%` }} /></span>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
      <p className="cmp-note">{t('companion.ach.note')}</p>
    </section>
  )
}

const CompanionCharacter = ({ game, character, ago, live = false }) => {
  const { t, i18n } = useTranslation()
  const n = (v) => Math.round(v).toLocaleString(i18n.language)
  const hours = Math.floor(character.playTime / 3600)
  const zone = game.zones.find((z) => z.key === character.lastZone)?.n ?? character.lastZone
  return (
    <div className="cmp-view cmp-view--cols">
      <section className="cmp-card cmp-hero">
        <h2>{character.name}</h2>
        <p className="cmp-muted">{t('companion.char.level', { level: character.level })}{zone ? ` · ${zone}` : ''}</p>
        <Bar kind="hp" value={character.hp} max={character.maxHp} label={`${t('companion.char.hp')} ${n(character.hp)} / ${n(character.maxHp)}`} />
        <Bar kind="mp" value={character.mana} max={character.maxMana} label={`${t('companion.char.mana')} ${n(character.mana)} / ${n(character.maxMana)}`} />
        <Bar kind="xp" value={character.xp.into} max={character.xp.need || 1}
          label={character.xp.need ? `${t('companion.char.xp')} ${n(character.xp.into)} / ${n(character.xp.need)}` : t('companion.char.maxLevel')} />
        {live ? (
          <p className="cmp-note cmp-live-line"><span className="cmp-live-dot" /> {t('companion.live.onMap')}</p>
        ) : (
          <p className="cmp-note">{t('companion.char.savedAgo', { ago })}</p>
        )}
      </section>

      <section className="cmp-card">
        <h3 className="cmp-h3">{t('companion.char.attributes')}</h3>
        <dl className="cmp-attrs">
          {ATTRS.map((a) => (
            <div key={a}><dt>{t(`companion.stat.${a}`)}</dt><dd>{character.attrs[a]}</dd></div>
          ))}
        </dl>
        {character.attributePoints > 0 && <p className="cmp-good">{t('companion.char.freePoints', { count: character.attributePoints })}</p>}
        {character.skillPoints > 0 && <p className="cmp-good">{t('companion.char.skillPoints', { count: character.skillPoints })}</p>}
      </section>

      <Crafting game={game} jobs={character.crafting} />

      {game.ach && <Achievements game={game} character={character} />}

      <section className="cmp-card cmp-facts">
        {!game.ach && (
          <span><FontAwesomeIcon icon={faTrophy} /> {t('companion.char.achievements', { count: Object.keys(character.achievements.done).length })}</span>
        )}
        <span><FontAwesomeIcon icon={faClock} /> {t('companion.char.played', { hours })}</span>
      </section>
    </div>
  )
}

export default CompanionCharacter
