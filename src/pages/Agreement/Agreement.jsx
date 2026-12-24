import React, { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faBookOpen, faCircleInfo, faDatabase, faEye, faGavel, faGears } from '@fortawesome/free-solid-svg-icons'
import { AGREEMENT_VERSION, MESSAGE_DAYS } from '../../lib/agreement'
import { formatDate, getLang } from '../../utils/helpers'
import '../Forum/ForumRules.css'
import './Agreement.css'

const SECTIONS = [
  { key: 'stored', icon: faDatabase },
  { key: 'purpose', icon: faGears },
  { key: 'shared', icon: faEye },
  { key: 'rules', icon: faBookOpen },
  { key: 'actions', icon: faGavel },
  { key: 'more', icon: faCircleInfo },
]

const Agreement = () => {
  const { t } = useTranslation()

  useEffect(() => { document.title = t('agreement.pageTitle') }, [t])

  // Al mediodía: con la fecha sola, en América se vería el día anterior.
  const date = formatDate(`${AGREEMENT_VERSION}T12:00:00`, getLang())

  return (
    <>
      <div className="content-header">
        <h1 className="content-header-title">{t('agreement.title')}</h1>
        <p className="content-header-subtitle">TikiTiki Studios · {date}</p>
      </div>

      <div className="content-body">
        <div className="forum-rules-list">
          {SECTIONS.map(({ key, icon }) => (
            <section key={key} className="forum-rule-card agreement-section">
              <span className="forum-rule-icon"><FontAwesomeIcon icon={icon} /></span>
              <div>
                <h2 className="forum-rule-title">{t(`agreement.${key}.title`)}</h2>
                <ul>
                  {t(`agreement.${key}.items`, { returnObjects: true, days: MESSAGE_DAYS }).map((item) => <li key={item}>{item}</li>)}
                </ul>
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  )
}

export default Agreement
