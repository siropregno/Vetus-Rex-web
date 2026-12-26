import React, { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faArrowDownWideShort, faArrowUpWideShort, faCoins, faWeightHanging } from '@fortawesome/free-solid-svg-icons'
import { CATEGORIES, SORTS, SHOWN_SLOTS, categoryOf, sortBag, formatKg } from '../../lib/companion'
import { ItemIcon } from './parts'

// Lo equipado y la bolsa, como quedaron en el último guardado. "Como en el juego" muestra cada
// objeto en su casillero; los otros órdenes son solo de esta vista (la bolsa del juego no cambia).
const CompanionBag = ({ game, character, onOpen }) => {
  const { t, i18n } = useTranslation()
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('slots')
  const [reverse, setReverse] = useState(false)
  const [query, setQuery] = useState('')

  const counts = useMemo(() => {
    const out = Object.fromEntries(CATEGORIES.map((c) => [c, 0]))
    for (const it of character.bag) {
      out.all += 1
      out[categoryOf(it)] += 1
    }
    return out
  }, [character.bag])

  const listed = useMemo(
    () => (sort === 'slots' ? null : sortBag(character.bag, { category, query, sort, reverse })),
    [character.bag, category, query, sort, reverse],
  )

  const matches = (it) => (category === 'all' || categoryOf(it) === category) && (!query.trim() || it.name.toLowerCase().includes(query.trim().toLowerCase()))

  const slots = useMemo(() => {
    if (sort !== 'slots') return null
    const grid = Array.from({ length: character.bagSize }, () => null)
    const extra = []
    for (const it of character.bag) {
      if (it.slot < grid.length && !grid[it.slot]) grid[it.slot] = it
      else extra.push(it)
    }
    return [...grid, ...extra]
  }, [character.bag, character.bagSize, sort])

  const cell = (it, key) => (
    <button
      key={key}
      type="button"
      className={`cmp-cell${it && !matches(it) ? ' is-dim' : ''}`}
      onClick={it ? () => onOpen(it, t('companion.bag.inBag')) : undefined}
      disabled={!it}
      aria-label={it ? `${it.name}${it.qty > 1 ? ` ×${it.qty}` : ''}` : t('companion.bag.empty')}
    >
      {it && <ItemIcon game={game} id={it.base} rarity={it.rarity} qty={it.qty} size={40} />}
    </button>
  )

  const over = character.weight > character.capacity
  return (
    <div className="cmp-view cmp-bag">
      <div className="cmp-bag-sum">
        <span><FontAwesomeIcon icon={faCoins} /> {t('companion.gold', { gold: character.gold.toLocaleString(i18n.language) })}</span>
        <span className={over ? 'cmp-bad' : ''}>
          <FontAwesomeIcon icon={faWeightHanging} /> {formatKg(character.weight, i18n.language)} / {t('companion.kg', { kg: formatKg(character.capacity, i18n.language) })}
        </span>
        <span>{t('companion.bag.slots', { used: character.bag.length, size: character.bagSize })}</span>
      </div>

      <h3 className="cmp-h3">{t('companion.bag.equipped')}</h3>
      <div className="cmp-equip">
        {SHOWN_SLOTS.map((slot) => {
          const it = character.equipped[slot]
          return (
            <button key={slot} type="button" className="cmp-eq" disabled={!it}
              onClick={it ? () => onOpen(it, t('companion.bag.isEquipped')) : undefined}
              aria-label={`${t(`companion.slot.${slot}`)}: ${it ? it.name : t('companion.bag.empty')}`}>
              {it ? <ItemIcon game={game} id={it.base} rarity={it.rarity} size={40} /> : <span className="cmp-eq-empty" />}
              <small>{t(`companion.slot.${slot}`)}</small>
            </button>
          )
        })}
      </div>

      <h3 className="cmp-h3">{t('companion.bag.title')}</h3>
      <div className="cmp-chips" role="group" aria-label={t('companion.bag.category')}>
        {CATEGORIES.filter((c) => c === 'all' || counts[c] > 0).map((c) => (
          <button key={c} type="button" className={`button-b cmp-filter${category === c ? ' active' : ''}`} aria-pressed={category === c} onClick={() => setCategory(c)}>
            {t(`companion.cat.${c}`)} <b>{counts[c]}</b>
          </button>
        ))}
      </div>
      <div className="cmp-sortbar">
        <input type="search" className="input-field" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('companion.bag.search')} aria-label={t('companion.bag.search')} />
        <select className="select-field" value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t('companion.bag.sort')}>
          <option value="slots">{t('companion.sort.slots')}</option>
          {SORTS.map((s) => <option key={s} value={s}>{t(`companion.sort.${s}`)}</option>)}
        </select>
        <button type="button" className="icon-btn cmp-icon-btn" disabled={sort === 'slots'} onClick={() => setReverse((r) => !r)}
          aria-pressed={reverse} aria-label={t('companion.bag.reverse')}>
          <FontAwesomeIcon icon={reverse ? faArrowUpWideShort : faArrowDownWideShort} />
        </button>
      </div>
      {sort !== 'slots' && <p className="cmp-note">{t('companion.bag.viewOnly')}</p>}

      {slots ? (
        <div className="cmp-grid">{slots.map((it, i) => cell(it, i))}</div>
      ) : listed.length > 0 ? (
        <div className="cmp-grid">{listed.map((it) => cell(it, `${it.slot}-${it.id}`))}</div>
      ) : (
        <p className="cmp-muted cmp-center">{t('companion.bag.none')}</p>
      )}
    </div>
  )
}

export default CompanionBag
