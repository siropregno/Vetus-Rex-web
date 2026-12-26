import React, { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faXmark } from '@fortawesome/free-solid-svg-icons'
import { readItem, formatKg, sourceText } from '../../lib/companion'

/** El ícono de un objeto, de la hoja public/companion-data/iconos.png. */
export const ItemIcon = ({ game, id, rarity = 0, qty = 0, size = 44 }) => {
  const at = game.ico.at[id]
  const { cols, rows, f } = game.ico
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) }
  if (at) {
    style.backgroundImage = `url(/companion-data/iconos.png?v=${f})`
    style.backgroundSize = `${cols * 100}% ${rows * 100}%`
    style.backgroundPosition = `${(at[0] / Math.max(1, cols - 1)) * 100}% ${(at[1] / Math.max(1, rows - 1)) * 100}%`
  }
  return (
    <span className={`cmp-ico cmp-r${rarity}${at ? '' : ' cmp-ico--q'}`} style={style} aria-hidden="true">
      {/* Sin ícono (un objeto que los datos no conocen): un «?», nunca un casillero que parezca vacío. */}
      {!at && '?'}
      {qty > 1 && <b className="cmp-ico-qty">{qty}</b>}
    </span>
  )
}

/** Una barra (vida, maná, XP) con su número. */
export const Bar = ({ kind, value, max, label }) => {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div className={`cmp-bar cmp-bar--${kind}`} role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
      <span style={{ width: `${pct}%` }} />
      <b>{label}</b>
    </div>
  )
}

/** Hoja que sube desde abajo (el detalle de un objeto, de una criatura...). */
export const Sheet = ({ onClose, title, children }) => {
  const { t } = useTranslation()
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })
  useEffect(() => {
    const prev = document.activeElement
    ref.current?.focus()
    const onKey = (e) => { if (e.key === 'Escape') closeRef.current() }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [])
  return (
    <div className="cmp-shade" onClick={onClose}>
      <div className="cmp-sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="icon-btn cmp-sheet-close" onClick={onClose} aria-label={t('companion.close')}>
          <FontAwesomeIcon icon={faXmark} />
        </button>
        {children}
      </div>
    </div>
  )
}

const STAT_KEYS = ['armor', 'attack_speed', 'damage', 'dexterity', 'health', 'strength', 'vitality', 'intelligence', 'faith', 'mana']

/** El detalle de un objeto: lo guardado (bolsa o equipado) o, desde la guía, solo su id. */
export const ItemSheet = ({ game, entry, character, where, onClose }) => {
  const { t, i18n } = useTranslation()
  const item = typeof entry === 'string' ? readItem(entry, game) : entry
  const def = item.def
  const tooHigh = character && item.isEquipment && item.level > character.level
  return (
    <Sheet onClose={onClose} title={item.name}>
      <div className="cmp-item-head">
        <ItemIcon game={game} id={item.base} rarity={item.rarity} size={56} />
        <div>
          <h3 className={`cmp-rt${item.rarity}`}>{item.name}</h3>
          <p className="cmp-muted">
            {t(`companion.type.${item.type}`)} · {t(`companion.rarity.r${item.rarity}`)}
            {item.qty > 1 && ` · ×${item.qty}`}
          </p>
        </div>
      </div>
      {where && <p className="cmp-where">{where}</p>}
      {tooHigh && <p className="cmp-warn">{t('companion.item.needLevel', { level: item.level, mine: character.level })}</p>}
      {def && (def.st.length > 0 || def.lv) && (
        <ul className="cmp-stats">
          {def.st.map((line) => <li key={line}>{line}</li>)}
          {def.lv && <li className={tooHigh ? 'cmp-bad' : ''}>{t('companion.item.level', { level: item.level })}</li>}
        </ul>
      )}
      {item.mods.length > 0 && (
        <ul className="cmp-stats cmp-stats--mods">
          {item.mods.map((m, i) => (
            <li key={i}>
              {Number(m.value) >= 0 ? '+' : ''}{m.value}{Number(m.type) === 1 ? '%' : ''}{' '}
              {STAT_KEYS.includes(m.stat) ? t(`companion.stat.${m.stat}`) : m.stat}
            </li>
          ))}
        </ul>
      )}
      {def?.d && <p className="cmp-desc">{def.d}</p>}
      <p className="cmp-muted">
        {item.value !== null && <>{t('companion.item.value', { gold: item.value * item.qty })} · </>}
        {t('companion.kg', { kg: formatKg(item.isEquipment ? 2 * item.qty : (def?.w || 1) * item.qty, i18n.language) })}
      </p>
      {def?.src?.length > 0 && (
        <>
          <h4 className="cmp-h4">{t('companion.item.sources')}</h4>
          <ul className="cmp-list">
            {def.src.map((s, i) => <li key={i}>{sourceText(t, s)}</li>)}
          </ul>
        </>
      )}
      {!item.known && <p className="cmp-muted">{t('companion.item.unknown')}</p>}
    </Sheet>
  )
}
