import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faPlus, faMinus, faLocationCrosshairs, faFlag, faDungeon, faShieldHalved, faMapPin, faXmark } from '@fortawesome/free-solid-svg-icons'
import { mapFraction, distance } from '../../lib/companion'
import { PING_COLORS, markerClear, markerSet, worldAt } from '../../lib/companionLive'
import { Bar, ItemIcon } from './parts'

const MIN_K = 1
const MAX_K = 6
const START_K = 2.4

const zoneOf = (game, key) => game.zones.find((z) => z.key === key)
// El nombre a la izquierda del punto: Andren tiene a Nivo a 8 m al este y Lobbe, el cartel de la Ciudad.
const NAME_LEFT = ['andren', 'lobbe']

// El mapa del juego (el del minimapa) con la última posición guardada, el marcador, las zonas y
// los NPC. Se mueve con el dedo (uno arrastra, dos acercan) o con la rueda del mouse.
// Con el juego abierto (live, fase 2): tu posición y rumbo, los compañeros de la partida, sus
// marcadores compartidos y los pings, en vivo; el mapa te sigue hasta que lo arrastras, y el
// marcador se pone o se saca desde acá (lo hace el juego, como Shift+G).
const CompanionMap = ({ game, character, ago, focus, onFocusDone, live = null, onMarker = null }) => {
  const { t } = useTranslation()
  const [follow, setFollow] = useState(true)
  const [placing, setPlacing] = useState(false)
  const [sent, setSent] = useState(null) // 'set' | 'clear': pedido al juego, hasta que se vea
  const boxRef = useRef(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [view, setView] = useState(null) // {k, x, y}: escala y corrimiento en px de la caja
  const [sel, setSel] = useState(null) // {kind: me|marker|npc|zone|portal, id}
  const pointers = useRef(new Map())
  const gesture = useRef(null)

  const map = game.map
  const aspect = (map.x1 - map.x0) / (map.z1 - map.z0)
  // Con k = 1 el mapa cubre la caja entera.
  const base = useMemo(() => {
    if (!box.w || !box.h) return null
    let w = box.w
    let h = w / aspect
    if (h < box.h) {
      h = box.h
      w = h * aspect
    }
    return { w, h }
  }, [box, aspect])

  useEffect(() => {
    const el = boxRef.current
    if (!el) return undefined
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const clamp = useCallback((v) => {
    const k = Math.min(MAX_K, Math.max(MIN_K, v.k))
    const w = base.w * k
    const h = base.h * k
    return { k, x: Math.min(0, Math.max(box.w - w, v.x)), y: Math.min(0, Math.max(box.h - h, v.y)) }
  }, [base, box])

  const centerOn = useCallback((wx, wz, k) => {
    const f = mapFraction(map, wx, wz)
    if (!f || !base) return
    setView(clamp({ k, x: box.w / 2 - f.fx * base.w * k, y: box.h / 2 - f.fz * base.h * k }))
  }, [map, base, box, clamp])

  const outside = live ? live.world === 'world-00' : character.world === 'world-00'
  const me = live ? (outside ? live.pos : null) : outside ? character.pos : null
  const meOnMap = useMemo(() => me && mapFraction(map, me.x, me.z), [map, me])
  const marker = live
    ? (outside ? live.marker : null)
    : character.marker && character.marker.world === character.world ? character.marker : null
  const canMark = Boolean(live && outside && onMarker)

  // El pedido llegó al juego: el marcador del estado cambió.
  const markerKey = marker ? `${marker.x},${marker.z}` : ''
  useEffect(() => { setSent(null) }, [markerKey])
  // Si el juego no lo hizo (muy seguido, en la mazmorra), el aviso no queda para siempre.
  useEffect(() => {
    if (!sent) return undefined
    const id = setTimeout(() => setSent(null), 6000)
    return () => clearTimeout(id)
  }, [sent])
  useEffect(() => { if (!canMark) setPlacing(false) }, [canMark])

  // Primera vista: centrada en el personaje; si quedó en la mazmorra, en su entrada; si no, el
  // mapa entero. Después, al cambiar el tamaño, la misma vista dentro de los bordes.
  const startAt = useMemo(() => {
    if (meOnMap) return meOnMap
    if (character.lastZone === 'Cave Ruins' && game.portal) return mapFraction(map, game.portal.x, game.portal.z)
    return null
  }, [meOnMap, character.lastZone, game.portal, map])
  useEffect(() => {
    if (!base) return
    setView((v) => {
      if (v) return clamp(v)
      if (startAt) {
        return clamp({ k: START_K, x: box.w / 2 - startAt.fx * base.w * START_K, y: box.h / 2 - startAt.fz * base.h * START_K })
      }
      return clamp({ k: MIN_K, x: (box.w - base.w) / 2, y: (box.h - base.h) / 2 })
    })
  }, [base, box, clamp, startAt])

  // En vivo, el mapa sigue al personaje (hasta que se lo arrastra; el botón de centrar lo vuelve a
  // prender).
  const following = Boolean(live && follow && meOnMap)
  useEffect(() => {
    if (!following || !base) return
    setView((v) => (v ? clamp({ k: v.k, x: box.w / 2 - meOnMap.fx * base.w * v.k, y: box.h / 2 - meOnMap.fz * base.h * v.k }) : v))
  }, [following, meOnMap, base, box, clamp])

  // "Ver en el mapa" desde la guía.
  useEffect(() => {
    if (!focus || !base) return
    const npc = focus.kind === 'npc' ? game.npcs[focus.id] : null
    if (npc && npc.x !== null) centerOn(npc.x, npc.z, 3)
    setSel(focus)
    onFocusDone()
  }, [focus, base, game, centerOn, onFocusDone])

  const zoomAt = useCallback((px, py, factor) => {
    setView((v) => {
      if (!v) return v
      const k = Math.min(MAX_K, Math.max(MIN_K, v.k * factor))
      return clamp({ k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k })
    })
  }, [clamp])

  // La rueda: listener propio para poder frenar el scroll de la página (el de React es pasivo).
  useEffect(() => {
    const el = boxRef.current
    if (!el) return undefined
    const onWheel = (e) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.2 : 1 / 1.2)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  const local = (e) => {
    const r = boxRef.current.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const startGesture = () => {
    const pts = [...pointers.current.values()]
    if (pts.length === 1) {
      gesture.current = { kind: 'pan', from: pts[0], view, moved: false }
    } else if (pts.length === 2) {
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
      gesture.current = { kind: 'pinch', dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1, mid, view, moved: true }
    } else {
      gesture.current = null
    }
  }

  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    pointers.current.set(e.pointerId, local(e))
    startGesture()
  }

  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId) || !gesture.current || !view) return
    pointers.current.set(e.pointerId, local(e))
    const g = gesture.current
    const pts = [...pointers.current.values()]
    if (g.kind === 'pan' && pts.length === 1) {
      const dx = pts[0].x - g.from.x
      const dy = pts[0].y - g.from.y
      if (!g.moved && Math.hypot(dx, dy) < 5) return
      if (!g.moved) {
        g.moved = true
        setFollow(false)
        boxRef.current.setPointerCapture?.(e.pointerId)
      }
      setView(clamp({ k: g.view.k, x: g.view.x + dx, y: g.view.y + dy }))
    } else if (g.kind === 'pinch' && pts.length === 2) {
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
      if (live) setFollow(false)
      const k = Math.min(MAX_K, Math.max(MIN_K, (g.view.k * dist) / g.dist))
      // El punto del mapa que estaba bajo el centro de los dedos sigue bajo el centro.
      const wx = (g.mid.x - g.view.x) / g.view.k
      const wy = (g.mid.y - g.view.y) / g.view.k
      setView(clamp({ k, x: mid.x - wx * k, y: mid.y - wy * k }))
    }
  }

  const onPointerUp = (e) => {
    const g = gesture.current
    pointers.current.delete(e.pointerId)
    const tap = g && g.kind === 'pan' && !g.moved && !e.target.closest('button')
    if (tap && placing && view && base) {
      // Poner el marcador donde se tocó: lo pone el juego, que lo devuelve con el estado.
      const p = local(e)
      const at = worldAt(map, (p.x - view.x) / view.k / base.w, (p.y - view.y) / view.k / base.h)
      if (at && onMarker(markerSet(at.x, at.z))) {
        setSent('set')
        setSel({ kind: 'marker' })
      }
      setPlacing(false)
    } else if (tap) {
      // Un toque sin arrastrar en el fondo cierra la ficha.
      setSel(null)
    }
    startGesture()
  }

  const pin = (x, z) => {
    const f = mapFraction(map, x, z)
    return f && { left: `${f.fx * 100}%`, top: `${f.fz * 100}%` }
  }

  const zones = game.zones.filter((z) => z.x !== null && mapFraction(map, z.x, z.z))
  const lastZone = zoneOf(game, character.lastZone)
  const zoneName = lastZone?.n ?? character.lastZone

  const card = (() => {
    const far = (p) => (me ? t('companion.map.away', { m: Math.round(distance(me, p)) }) : '')
    if (placing) {
      return (
        <>
          <h3>{t('companion.live.placeMarker')}</h3>
          <p>{t('companion.live.placeHint')}</p>
        </>
      )
    }
    if (sel?.kind === 'marker' && (marker || sent)) {
      return (
        <>
          <h3>{t('companion.map.marker')}</h3>
          {sent ? (
            <p>{t(sent === 'set' ? 'companion.live.markerSent' : 'companion.live.markerClearSent')}</p>
          ) : (
            <p>{[far(marker), marker.shared ? t('companion.map.markerShared') : ''].filter(Boolean).join(' · ')}</p>
          )}
          {canMark && marker && !sent && (
            <div className="cmp-actions cmp-actions--left">
              <button type="button" className="button-b" onClick={() => { if (onMarker(markerClear())) setSent('clear') }}>
                <FontAwesomeIcon icon={faXmark} /> {t('companion.live.clearMarker')}
              </button>
            </div>
          )}
        </>
      )
    }
    if (sel?.kind === 'npc' && game.npcs[sel.id]) {
      const n = game.npcs[sel.id]
      return (
        <>
          <h3>{n.n} <small>{n.role}</small></h3>
          <p>
            {[n.x !== null && far(n), n.q.length > 0 && t('companion.map.npcQuests', { count: n.q.length }), n.shop.length > 0 && t('companion.map.npcShop', { count: n.shop.length })]
              .filter(Boolean).join(' · ')}
          </p>
        </>
      )
    }
    if ((sel?.kind === 'zone' || sel?.kind === 'portal') && (sel.kind === 'portal' ? game.portal : zoneOf(game, sel.id))) {
      const z = sel.kind === 'portal' ? zoneOf(game, 'Cave Ruins') ?? { n: game.portal.n, c: [], m: [] } : zoneOf(game, sel.id)
      return (
        <>
          <h3>{z.n} {z.safe && <small className="cmp-safe"><FontAwesomeIcon icon={faShieldHalved} /> {t('companion.map.safe')}</small>}</h3>
          {z.c.length + z.m.length > 0 ? (
            <div className="cmp-zone-things">
              {z.c.map((c) => <span key={c} className="cmp-chip">{game.creatures[c]?.n ?? c}</span>)}
              {z.m.map((m) => <ItemIcon key={m} game={game} id={m} size={30} />)}
            </div>
          ) : (
            <p className="cmp-muted">{t(z.safe ? 'companion.map.safeHint' : 'companion.map.nothing')}</p>
          )}
        </>
      )
    }
    if (live) {
      return (
        <>
          <h3>{character.name} {zoneName && <small>{zoneName}</small>}</h3>
          <p className="cmp-live-line">
            <span className="cmp-live-dot" />{' '}
            {live.dead ? t('companion.live.dead') : outside ? t('companion.live.onMap') : t('companion.live.inside', { zone: zoneName || '—' })}
          </p>
          <div className="cmp-live-bars">
            <Bar kind="hp" value={character.hp} max={character.maxHp} label={`${t('companion.char.hp')} ${character.hp} / ${character.maxHp}`} />
            <Bar kind="mp" value={character.mana} max={character.maxMana} label={`${t('companion.char.mana')} ${character.mana} / ${character.maxMana}`} />
          </div>
        </>
      )
    }
    return (
      <>
        <h3>{character.name} {zoneName && <small>{zoneName}</small>}</h3>
        <p>{meOnMap ? t('companion.map.lastSave', { ago }) : t('companion.map.offMap', { zone: zoneName || '—', ago })}</p>
      </>
    )
  })()

  const k = view?.k ?? 1
  return (
    <div className="cmp-map">
      <div
        className="cmp-map-box"
        ref={boxRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {base && view && (
          // La imagen se agranda con el zoom; los pines y los nombres van en otra capa del mismo
          // tamaño en pantalla que solo se traslada, así el texto se dibuja siempre a su tamaño y no
          // se borronea (un texto dentro de la capa escalada se estira como imagen en el celular).
          <div
            className={`cmp-map-content${following ? ' is-follow' : ''}`}
            style={{ width: base.w, height: base.h, transform: `translate(${view.x}px, ${view.y}px) scale(${k})` }}
          >
            <img src={`/companion-data/mapa.webp?v=${map.f}`} alt="" draggable="false" />
          </div>
        )}
        {base && view && (
          <div
            className={`cmp-map-pins${live ? ' is-live' : ''}${following ? ' is-follow' : ''}${placing ? ' is-placing' : ''}`}
            style={{ width: base.w * k, height: base.h * k, transform: `translate(${view.x}px, ${view.y}px)` }}
          >
            {zones.map((z) => (
              <button key={z.key} type="button" className={`cmp-pin cmp-pin--zone${z.safe ? ' cmp-pin--safe' : ''}`} style={pin(z.x, z.z)}
                onClick={() => setSel({ kind: 'zone', id: z.key })}>
                {z.n}
              </button>
            ))}
            {game.portal && pin(game.portal.x, game.portal.z) && (
              <button type="button" className="cmp-pin cmp-pin--portal" style={pin(game.portal.x, game.portal.z)}
                onClick={() => setSel({ kind: 'portal' })} aria-label={game.portal.n}>
                <FontAwesomeIcon icon={faDungeon} />
              </button>
            )}
            {Object.entries(game.npcs).filter(([, n]) => n.x !== null && pin(n.x, n.z)).map(([id, n]) => (
              <button key={id} type="button" className={`cmp-pin cmp-pin--npc${NAME_LEFT.includes(id) ? ' cmp-pin--rev' : ''}${sel?.kind === 'npc' && sel.id === id ? ' is-sel' : ''}`}
                style={pin(n.x, n.z)} onClick={() => setSel({ kind: 'npc', id })}>
                <i>{n.n.slice(0, 1)}</i><span>{n.n}</span>
              </button>
            ))}
            {live && outside && live.pings.filter((p) => pin(p.x, p.z)).map((p, i) => (
              <span key={`ping-${i}-${p.x}-${p.z}`} className="cmp-pin cmp-pin--ping" style={{ ...pin(p.x, p.z), '--ping': PING_COLORS[p.k] }} />
            ))}
            {live && outside && live.marks.filter((m) => pin(m.x, m.z)).map((m, i) => (
              <span key={`mark-${i}`} className="cmp-pin cmp-pin--marker cmp-pin--ally" style={pin(m.x, m.z)} title={t('companion.live.allyMarker', { name: m.n })}>
                <FontAwesomeIcon icon={faFlag} />
              </span>
            ))}
            {live && outside && live.party.filter((p) => pin(p.x, p.z)).map((p, i) => (
              <span key={`ally-${i}-${p.n}`} className="cmp-pin cmp-pin--ally-dot" style={pin(p.x, p.z)}>
                <i /><span>{p.n}</span>
              </span>
            ))}
            {marker && pin(marker.x, marker.z) && (
              <button type="button" className={`cmp-pin cmp-pin--marker${sel?.kind === 'marker' ? ' is-sel' : ''}`} style={pin(marker.x, marker.z)}
                onClick={() => setSel({ kind: 'marker' })} aria-label={t('companion.map.marker')}>
                <FontAwesomeIcon icon={faFlag} />
              </button>
            )}
            {meOnMap && (
              <button type="button" className={`cmp-pin cmp-pin--me${live?.dead ? ' is-dead' : ''}`} style={pin(me.x, me.z)} onClick={() => setSel(null)} aria-label={character.name}>
                {live && <b className="cmp-heading" style={{ transform: `rotate(${live.yaw}deg)` }} />}
                <i />
              </button>
            )}
          </div>
        )}
        <div className="cmp-map-tools">
          <button type="button" className="icon-btn" onClick={() => zoomAt(box.w / 2, box.h / 2, 1.5)} aria-label={t('companion.map.zoomIn')}><FontAwesomeIcon icon={faPlus} /></button>
          <button type="button" className="icon-btn" onClick={() => zoomAt(box.w / 2, box.h / 2, 1 / 1.5)} aria-label={t('companion.map.zoomOut')}><FontAwesomeIcon icon={faMinus} /></button>
          {meOnMap && (
            <button type="button" className={`icon-btn${following ? ' active' : ''}`} onClick={() => { centerOn(me.x, me.z, Math.max(k, START_K)); setFollow(true); setSel(null) }} aria-label={t('companion.map.centerMe')}>
              <FontAwesomeIcon icon={faLocationCrosshairs} />
            </button>
          )}
          {canMark && (
            <button type="button" className={`icon-btn${placing ? ' active' : ''}`} onClick={() => { setPlacing((v) => !v); setSel(null) }}
              aria-pressed={placing} aria-label={t(placing ? 'companion.live.cancel' : 'companion.live.placeMarker')}>
              <FontAwesomeIcon icon={placing ? faXmark : faMapPin} />
            </button>
          )}
          {marker && pin(marker.x, marker.z) && (
            <button type="button" onClick={() => { centerOn(marker.x, marker.z, Math.max(k, START_K)); setSel({ kind: 'marker' }) }} aria-label={t('companion.map.centerMarker')}>
              <FontAwesomeIcon icon={faFlag} />
            </button>
          )}
        </div>
      </div>
      <div className="cmp-map-card" aria-live="polite">
        {card}
      </div>
    </div>
  )
}

export default CompanionMap
