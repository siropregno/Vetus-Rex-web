import React, { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthContext } from '../../hooks/useAuthContext'
import { hasAccepted } from '../../lib/agreement'
import { langPath } from '../../utils/helpers'
import '../Modal/Modal.css'
import './AgreementGate.css'

/**
 * Pide aceptar los términos y condiciones a quien ya tenía cuenta, o a todos si cambió la versión. Aceptar lo guarda en
 * la cuenta; no aceptar cierra la sesión. No usa Modal: ahí Escape o un click afuera valen como "No".
 */
const AgreementGate = () => {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const { user, acceptAgreement, signOut } = useAuthContext()
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  // Ni mientras los lee ni en medio de recuperar la contraseña: ahí espera a la página siguiente.
  const later = /^\/[a-z]{2}\/(terms|reset-password)\/?$/.test(pathname)
  const open = Boolean(user) && !hasAccepted(user) && !later

  useEffect(() => {
    if (!open) return undefined
    document.body.classList.add('modal-open')
    return () => document.body.classList.remove('modal-open')
  }, [open])

  if (!open) return null

  const accept = async () => {
    setSaving(true)
    setFailed(false)
    const { error } = await acceptAgreement()
    setFailed(Boolean(error))
    setSaving(false)
  }

  return (
    <div className="modal-overlay">
      <div className="modal-container" role="dialog" aria-modal="true" aria-labelledby="agreement-gate-title">
        <h3 id="agreement-gate-title" className="modal-title">{t('agreement.title')}</h3>
        <div className="modal-body">
          <p className="modal-message">{t('agreement.gate')}</p>
          <a className="text-link agreement-gate-link" href={langPath('/terms')} target="_blank" rel="noopener noreferrer">{t('agreement.read')}</a>
          {failed && <p className="agreement-gate-error" role="alert">{t('agreement.failed')}</p>}
        </div>
        <div className="modal-actions">
          <button type="button" className="button-b" onClick={signOut} disabled={saving}>{t('agreement.decline')}</button>
          <button type="button" className="button-a" onClick={accept} disabled={saving}>{t('agreement.accept')}</button>
        </div>
      </div>
    </div>
  )
}

export default AgreementGate
