import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faHammer, faUserGroup, faTrophy, faClock } from '@fortawesome/free-solid-svg-icons'
import { useAuthContext } from '../../hooks/useAuthContext'
import { friendsApi } from '../../lib/database'
import { POLL_MS, friendStatus, isPlaying } from '../../lib/friends'
import { jobState, formatDuration } from '../../lib/companion'
import { langPath } from '../../utils/helpers'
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

// Los amigos con el juego abierto: la misma lista que el juego y el perfil (lib/friends.js).
const Friends = () => {
  const { t } = useTranslation()
  const [list, setList] = useState(null)
  useEffect(() => {
    let alive = true
    const load = async () => {
      const res = await friendsApi.getState()
      if (alive && !res.error && !res.unavailable) setList(res.state.friends.filter((f) => f.kind === 'friend'))
    }
    load()
    const id = setInterval(load, POLL_MS)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [])
  if (!list) return null
  const online = list.filter((f) => f.online)
  return (
    <section className="cmp-card">
      <h3 className="cmp-h3"><FontAwesomeIcon icon={faUserGroup} /> {t('companion.char.friends', { online: online.length, total: list.length })}</h3>
      {online.length === 0 ? (
        <p className="cmp-muted">{t('companion.char.noFriendsOnline')}</p>
      ) : (
        <ul className="cmp-friends">
          {online.map((f) => {
            const st = friendStatus(f)
            return (
              <li key={f.username}>
                <i className={isPlaying(f) ? 'is-playing' : ''} />
                <b>{f.username}</b> <small>{t(st.key, st.params)}</small>
              </li>
            )
          })}
        </ul>
      )}
      <Link className="cmp-link" to={langPath('/profile?tab=friends')}>{t('companion.char.allFriends')}</Link>
    </section>
  )
}

const CompanionCharacter = ({ game, character, ago }) => {
  const { t, i18n } = useTranslation()
  const { user } = useAuthContext()
  const n = (v) => Math.round(v).toLocaleString(i18n.language)
  const hours = Math.floor(character.playTime / 3600)
  const zone = game.zones.find((z) => z.key === character.lastZone)?.n ?? character.lastZone
  return (
    <div className="cmp-view">
      <section className="cmp-card cmp-hero">
        <h2>{character.name}</h2>
        <p className="cmp-muted">{t('companion.char.level', { level: character.level })}{zone ? ` · ${zone}` : ''}</p>
        <Bar kind="hp" value={character.hp} max={character.maxHp} label={`${t('companion.char.hp')} ${n(character.hp)} / ${n(character.maxHp)}`} />
        <Bar kind="mp" value={character.mana} max={character.maxMana} label={`${t('companion.char.mana')} ${n(character.mana)} / ${n(character.maxMana)}`} />
        <Bar kind="xp" value={character.xp.into} max={character.xp.need || 1}
          label={character.xp.need ? `${t('companion.char.xp')} ${n(character.xp.into)} / ${n(character.xp.need)}` : t('companion.char.maxLevel')} />
        <p className="cmp-note">{t('companion.char.savedAgo', { ago })}</p>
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
      {user && <Friends />}

      <section className="cmp-card cmp-facts">
        <span><FontAwesomeIcon icon={faTrophy} /> {t('companion.char.achievements', { count: character.achievements })}</span>
        <span><FontAwesomeIcon icon={faClock} /> {t('companion.char.played', { hours })}</span>
      </section>
    </div>
  )
}

export default CompanionCharacter
