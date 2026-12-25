import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthContext } from '../../hooks/useAuthContext'
import { langPath } from '../../utils/helpers'
import '../Login/Login.css'

const ChangePassword = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user, loading, changePassword } = useAuthContext()
  const [values, setValues] = useState({ current: '', next: '' })
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { document.title = t('changePassword.pageTitle') }, [t])
  // Se llega desde Opciones, casi siempre con la página bajada.
  useEffect(() => { window.scrollTo(0, 0) }, [])
  useEffect(() => {
    if (!loading && !user) navigate(langPath('/login'), { replace: true })
  }, [loading, user, navigate])

  const errorText = ({ message, code, status }) => {
    if (message === 'Invalid credentials') return t('changePassword.wrongCurrent')
    if (code === 'same_password') return t('changePassword.same')
    if (code === 'weak_password') return t('changePassword.weak')
    if (status === 429) return t('changePassword.wait')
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
    const result = await changePassword(values.current, values.next)
    if (result.error) setError(errorText(result.error))
    else setDone(true)
    setSaving(false)
  }

  const field = (name, props) => (
    <input type="password" name={name} value={values[name]} onChange={handleChange} className="input-field" required disabled={saving} {...props} />
  )

  return (
    <div className="content-container">
      <div className="login-card">
        <div className="login-header">
          <h2 className="login-title">{t('changePassword.title')}</h2>
        </div>

        {done && <p className="message success" role="status">{t('changePassword.done')}</p>}
        {!done && user && (
          <form onSubmit={handleSubmit} className="login-form">
            <div className="form-group">
              {field('current', { autoComplete: 'current-password', placeholder: t('changePassword.current') })}
            </div>
            <div className="form-group">
              {field('next', { autoComplete: 'new-password', minLength: 8, placeholder: t('changePassword.new') })}
              <small className="form-help">{t('register.passwordHelp')}</small>
            </div>
            {error && <p className="error-message" role="alert">{error}</p>}
            <button type="submit" className="button-a" disabled={saving}>{t('changePassword.save')}</button>
          </form>
        )}

        <div className="back-home">
          <button type="button" className="back-btn" onClick={() => navigate(langPath('/'))}>{t('login.backHome')}</button>
        </div>
      </div>
    </div>
  )
}

export default ChangePassword
