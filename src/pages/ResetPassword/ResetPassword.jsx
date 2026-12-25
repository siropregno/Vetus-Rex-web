import React, { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthContext } from '../../hooks/useAuthContext'
import { langPath } from '../../utils/helpers'
import { passwordErrorText } from '../../utils/passwordError'
import '../Login/Login.css'

/**
 * Recuperar la contraseña. Sin el código del email, manda el enlace; con él, guarda la nueva.
 * El código se usa recién al guardar: hay correos que abren los enlaces para revisarlos y lo gastarían.
 */
const ResetPassword = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { search } = useLocation()
  const { requestPasswordReset, resetPassword } = useAuthContext()
  const [token, setToken] = useState(() => new URLSearchParams(search).get('token_hash'))
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState('')
  const [error, setError] = useState('')

  useEffect(() => { document.title = t('changePassword.pageTitle') }, [t])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    const { error } = await (token ? resetPassword(token, value) : requestPasswordReset(value.trim()))
    setSaving(false)
    if (!error) {
      setDone(t(token ? 'changePassword.done' : 'reset.sent'))
      return
    }
    setError(passwordErrorText(t, error))
    // El enlace no sirve más: queda el formulario para pedir otro.
    if (error.message === 'Invalid link') {
      setToken(null)
      setValue('')
    }
  }

  const field = (props) => (
    <input
      key={props.name}
      value={value}
      onChange={({ target }) => { setValue(target.value); setError('') }}
      className="input-field"
      required
      disabled={saving}
      {...props}
    />
  )

  return (
    <div className="content-container">
      <div className="login-card">
        <div className="login-header">
          <h2 className="login-title login-title-long">{t('reset.title')}</h2>
        </div>

        {done ? <p className="message success" role="status">{done}</p> : (
          <form onSubmit={handleSubmit} className="login-form">
            <div className="form-group">
              {token
                ? field({ name: 'next', type: 'password', autoComplete: 'new-password', minLength: 8, placeholder: t('changePassword.new') })
                : field({ name: 'email', type: 'email', autoComplete: 'email', placeholder: t('register.emailPlaceholder') })}
              {token && <small className="form-help">{t('register.passwordHelp')}</small>}
            </div>
            {error && <p className="error-message" role="alert">{error}</p>}
            <button type="submit" className="button-a" disabled={saving}>{t(token ? 'changePassword.save' : 'reset.send')}</button>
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
