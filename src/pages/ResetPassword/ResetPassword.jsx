import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthContext } from '../../hooks/useAuthContext'
import { signedInWithPassword } from '../../lib/session'
import { langPath } from '../../utils/helpers'
import '../Login/Login.css'

/**
 * Una sola página para las dos cosas:
 * - sin sesión, pide el email y manda el enlace;
 * - con sesión, cambia la contraseña. Quien entró con la suya la escribe de nuevo; quien llegó por el
 *   enlace del email no, porque es justo la que olvidó.
 */
const ResetPassword = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user, session, loading, requestPasswordReset, changePassword } = useAuthContext()
  const [values, setValues] = useState({ identifier: '', current: '', next: '' })
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState('')
  const [error, setError] = useState('')
  // Supabase vuelve con el motivo en el hash cuando el enlace no sirve.
  const [expired] = useState(() => /error_code=otp_expired/.test(window.location.hash))

  useEffect(() => { document.title = t('reset.pageTitle') }, [t])

  const askCurrent = signedInWithPassword(session)

  const errorText = ({ message, code, status }) => {
    if (message === 'Invalid credentials') return t('reset.wrongCurrent')
    if (code === 'same_password') return t('reset.same')
    if (code === 'weak_password') return t('reset.weak')
    if (status === 429) return t('reset.wait')
    return t(!status || status >= 500 ? 'login.noConnection' : 'login.unexpectedError')
  }

  const handleChange = ({ target }) => {
    setValues((all) => ({ ...all, [target.name]: target.value }))
    setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    const result = user
      ? await changePassword(values.next, askCurrent ? values.current : undefined)
      : await requestPasswordReset(values.identifier.trim())
    if (result.error) setError(errorText(result.error))
    else setDone(t(user ? 'reset.done' : 'reset.sent'))
    setSaving(false)
  }

  const field = (name, props) => (
    <div className="form-group">
      <input name={name} value={values[name]} onChange={handleChange} className="input-field" required disabled={saving} {...props} />
      {name === 'next' && <small className="form-help">{t('register.passwordHelp')}</small>}
    </div>
  )

  return (
    <div className="content-container">
      <div className="login-card">
        <div className="login-header">
          <h2 className="login-title">{t(user ? 'reset.changeTitle' : 'reset.title')}</h2>
        </div>

        {done && <p className="message success" role="status">{done}</p>}
        {!done && !loading && (
          <form onSubmit={handleSubmit} className="login-form">
            {!user && field('identifier', { type: 'text', inputMode: 'email', autoComplete: 'username', autoCapitalize: 'none', spellCheck: false, placeholder: t('login.emailPlaceholder') })}
            {user && askCurrent && field('current', { type: 'password', autoComplete: 'current-password', placeholder: t('reset.current') })}
            {user && field('next', { type: 'password', autoComplete: 'new-password', minLength: 8, placeholder: t('reset.new') })}
            {(error || (expired && !user)) && <p className="error-message" role="alert">{error || t('reset.expired')}</p>}
            <button type="submit" className="button-a" disabled={saving}>{t(user ? 'reset.save' : 'reset.send')}</button>
          </form>
        )}

        <div className="back-home">
          <button type="button" className="back-btn" onClick={() => navigate(langPath('/'))}>{t('login.backHome')}</button>
        </div>
      </div>
    </div>
  )
}

export default ResetPassword
