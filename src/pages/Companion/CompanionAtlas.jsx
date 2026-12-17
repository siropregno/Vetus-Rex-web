import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCircleCheck, faSkull } from '@fortawesome/free-solid-svg-icons'
import { creatureState, ELITE_KILLS_TO_COMPLETE } from '../../lib/companion'
import { ItemIcon, Sheet } from './parts'

// El color de cada araña (más o menos el de su modelo en el juego).
const LOOK = {
  tiny_forest_spider: '#8a6a45',
  medium_forest_spider: '#6f5a35',
  forest_spider: '#55603a',
  spider_matriarch: '#6e2f4f',
  fire_spider: '#c2531d',
}

const Spider = ({ color, size = 52 }) => (
  <svg className="cmp-spider" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <g stroke={color} strokeWidth="3" strokeLinecap="round" fill="none">
      <path d="M26 30 L12 20 L6 28" /><path d="M26 34 L10 34 L4 44" /><path d="M27 38 L14 46 L10 58" /><path d="M28 27 L18 12 L10 10" />
      <path d="M38 30 L52 20 L58 28" /><path d="M38 34 L54 34 L60 44" /><path d="M37 38 L50 46 L54 58" /><path d="M36 27 L46 12 L54 10" />
    </g>
    <ellipse cx="32" cy="42" rx="11" ry="13" fill={color} />
    <circle cx="32" cy="26" r="7.5" fill={color} />
    <circle cx="29.5" cy="24.5" r="1.4" fill="#ffd9a0" /><circle cx="34.5" cy="24.5" r="1.4" fill="#ffd9a0" />
  </svg>
)

const range = (r) => (r[0] === r[1] ? `${r[0]}` : `${r[0]}–${r[1]}`)

const CreatureSheet = ({ game, id, bestiary, onClose, onOpenItem }) => {
  const { t } = useTranslation()
  const c = game.creatures[id]
  const kills = bestiary.kills[id] ?? 0
  const eliteKills = bestiary.eliteKills[id] ?? 0
  const state = creatureState(bestiary, id, c)
  return (
    <Sheet onClose={onClose} title={c.n}>
      <div className="cmp-item-head">
        <Spider color={LOOK[id] ?? '#777'} size={64} />
        <div>
          <h3>{c.n}</h3>
          <p className="cmp-muted">{c.sub} · {t(`companion.rank.${c.rank}`, { defaultValue: c.rank })}</p>
        </div>
      </div>
      <p className={state === 'complete' ? 'cmp-good' : 'cmp-muted'}>
        {state === 'complete' ? <><FontAwesomeIcon icon={faCircleCheck} /> {t('companion.atlas.complete', { kills })}</> : t('companion.atlas.kills', { kills, need: c.need })}
      </p>
      <dl className="cmp-attrs">
        <div><dt>{t('companion.atlas.level')}</dt><dd>{range(c.lv)}</dd></div>
        <div><dt>{t('companion.char.hp')}</dt><dd>{range(c.hp)}</dd></div>
        <div><dt>{t('companion.stat.damage')}</dt><dd>{range(c.dmg)}</dd></div>
        <div><dt>{t('companion.atlas.gold')}</dt><dd>{range(c.gold)}</dd></div>
      </dl>
      {c.pw.length > 0 && <p><b>{t('companion.atlas.powers')}:</b> {c.pw.join(', ')}</p>}
      {c.zones.length > 0 && (
        <p><b>{t('companion.atlas.zones')}:</b> {c.zones.map((z) => game.zones.find((x) => x.id === z)?.n ?? z).join(', ')}</p>
      )}
      {c.drops.length > 0 && (
        <>
          <h4 className="cmp-h4">{t('companion.atlas.drops')}</h4>
          <div className="cmp-drops">
            {c.drops.map((d) => (
              <button key={d.i} type="button" className="cmp-drop" onClick={() => onOpenItem(d.i)}>
                <ItemIcon game={game} id={d.i} rarity={game.items[d.i]?.r ?? 0} size={36} />
                <span>{game.items[d.i]?.n ?? d.i} <small>{range([d.min, d.max])}</small></span>
              </button>
            ))}
          </div>
        </>
      )}
      {c.elite && (
        <p className="cmp-muted">
          <FontAwesomeIcon icon={faSkull} /> {t('companion.atlas.elite', { level: range(c.elite.lv), hp: range(c.elite.hp), kills: eliteKills, need: ELITE_KILLS_TO_COMPLETE })}
        </p>
      )}
      {c.notes.map((note) => <p key={note} className="cmp-desc">{note}</p>)}
    </Sheet>
  )
}

// El Atlas del juego: una criatura se descubre con la primera muerte y se completa con las de su
// rango; un material, la primera vez que se junta del suelo.
const CompanionAtlas = ({ game, character, onOpenItem }) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(null)
  const b = character.bestiary
  const ids = Object.keys(game.creatures).sort((x, y) => game.creatures[x].lv[0] - game.creatures[y].lv[0])
  const found = ids.filter((id) => creatureState(b, id, game.creatures[id]) !== 'unknown').length
  const materials = [...new Set(game.zones.flatMap((z) => z.m))]
  const gathered = materials.filter((m) => b.gathered.includes(m)).length

  return (
    <div className="cmp-view">
      <p className="cmp-muted">{t('companion.atlas.progress', { found, total: ids.length })}</p>
      <div className="cmp-beasts">
        {ids.map((id) => {
          const c = game.creatures[id]
          const state = creatureState(b, id, c)
          const kills = b.kills[id] ?? 0
          if (state === 'unknown') {
            return (
              <div key={id} className="cmp-beast is-unknown">
                <Spider color="#3b342c" />
                <b>???</b>
                <small>{t('companion.atlas.unknown')}</small>
              </div>
            )
          }
          return (
            <button key={id} type="button" className={`cmp-beast${state === 'complete' ? ' is-complete' : ''}`} onClick={() => setOpen(id)}>
              <Spider color={LOOK[id] ?? '#777'} />
              <b>{c.n}</b>
              <small>{state === 'complete' ? <><FontAwesomeIcon icon={faCircleCheck} /> {kills}</> : `${kills} / ${c.need}`}</small>
              <span className="cmp-beast-bar"><span style={{ width: `${Math.min(100, (kills / c.need) * 100)}%` }} /></span>
            </button>
          )
        })}
      </div>

      <h3 className="cmp-h3">{t('companion.atlas.materials', { found: gathered, total: materials.length })}</h3>
      <div className="cmp-drops">
        {materials.map((m) => {
          const got = b.gathered.includes(m)
          return got ? (
            <button key={m} type="button" className="cmp-drop" onClick={() => onOpenItem(m)}>
              <ItemIcon game={game} id={m} rarity={game.items[m]?.r ?? 0} size={36} />
              <span>{game.items[m]?.n ?? m}</span>
            </button>
          ) : (
            <div key={m} className="cmp-drop is-unknown">
              <span className="cmp-ico cmp-ico--q" style={{ width: 36, height: 36 }} aria-hidden="true">?</span>
              <span>???</span>
            </div>
          )
        })}
      </div>

      {open && <CreatureSheet game={game} id={open} bestiary={b} onClose={() => setOpen(null)} onOpenItem={(i) => { setOpen(null); onOpenItem(i) }} />}
    </div>
  )
}

export default CompanionAtlas
