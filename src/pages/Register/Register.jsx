import React, { useState, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next'
import { useAuthContext } from '../../hooks/useAuthContext'
import { langPath, nextPath, withNext } from '../../utils/helpers'
import logger from '../../utils/logger'
import './Register.css'

// La misma regla que el juego: con otro carácter, la base rechaza la cuenta.
const USERNAME = /^[a-zA-Z0-9_]+$/

const Register = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  // ?next= is the page of this site to go back to (the companion sends its own).
  const next = nextPath(location.search)
  const nextParam = new URLSearchParams(location.search).get('next') && next
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: ''
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  
  const { signUp, user } = useAuthContext()

  useEffect(() => { document.title = t('register.pageTitle') }, [t])


  useEffect(() => {
    if (user) {
      navigate(next, { replace: true })
    }
  }, [user, navigate, next])

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
    if (error) setError('')
  }

  // Un 500 es la base rechazando la cuenta (nombre en uso, por ejemplo): Supabase no dice por qué y su
  // mensaje llega como "{}".
  const errorText = ({ code, status, message }) => {
    if (code === 'user_already_exists') return t('register.emailTaken')
    if (status === 500) return t('register.rejected')
    if (!status || status > 500) return t('register.unexpectedError')
    return message
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    if (!formData.username.trim()) {
      setError(t('register.usernameRequired'))
      setLoading(false)
      return
    }

    if (!USERNAME.test(formData.username.trim())) {
      setError(t('register.usernameInvalid'))
      setLoading(false)
      return
    }

    try {
      const { error } = await signUp(formData.email, formData.password, {
        username: formData.username.trim()
      })
      if (error) {
        setError(errorText(error))
      } else {
        navigate(next, { replace: true })
      }
    } catch (err) {
      setError(t('register.unexpectedError'))
      logger.error('Register error:', err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
    <div className="content-container">
      <div className="register-card">

        <div className="register-header">
          <h2 className="register-title">{t('register.title')}</h2>
          <p className="register-subtitle">{t('register.subtitle')}</p>
        </div>


        <form onSubmit={handleSubmit} className="register-form">
          <div className="form-group">
            <input
              type="text"
              name="username"
              value={formData.username}
              onChange={handleChange}
              className="input-field"
              placeholder={t('register.usernamePlaceholder')}
              required
              disabled={loading}
              minLength={3}
              maxLength={20}
            />
            <small className="form-help">
              {t('register.usernameHelp')}
            </small>
          </div>

          <div className="form-group">
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              className="input-field"
              placeholder={t('register.emailPlaceholder')}
              required
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              className="input-field"
              placeholder={t('register.passwordPlaceholder')}
              required
              disabled={loading}
              minLength={8}
            />
            <small className="form-help">
              {t('register.passwordHelp')}
            </small>
          </div>

          <label className="register-agreement">
            <input type="checkbox" name="agreement" required disabled={loading} />
            <span>
              <Trans i18nKey="agreement.checkbox" components={{ doc: <a href={langPath('/terms')} target="_blank" rel="noopener noreferrer" /> }} />
            </span>
          </label>

          {error && (
            <div className="error-message" role="alert" aria-live="polite">
              <span className="error-icon">⚠️</span>
              {error}
            </div>
          )}

          <button
            type="submit"
            className={`button-a ${loading ? 'loading' : ''}`}
            disabled={loading}
          >
            {loading ? (
              <>
                <div className="btn-spinner"></div>
                {t('register.submitLoading')}
              </>
            ) : (
              t('register.submit')
            )}
          </button>
        </form>


        <div className="register-footer">
          <p className="toggle-text">
            {t('register.hasAccount')}
            <a href={withNext(langPath('/login'), nextParam)} className="toggle-btn">
              {t('register.signIn')}
            </a>
          </p>
        </div>


        <div className="back-home">
          <button
            type="button"
            onClick={() => { navigate(langPath('/')) }}
            className="back-btn"
            disabled={loading}
          >
            {t('register.backHome')}
          </button>
        </div>
      </div>
    </div>
    </>
  )
}

export default Register
