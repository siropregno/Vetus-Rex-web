import React, { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { AGREEMENT_VERSION, MESSAGE_DAYS } from '../../lib/agreement'
import { formatDate, getLang } from '../../utils/helpers'
import './Agreement.css'

// Texto corrido con cláusulas numeradas (1.1, 1.2...), para poder citarlas en un ticket o una suspensión.
const Agreement = () => {
  const { t } = useTranslation()

  useEffect(() => { document.title = t('agreement.pageTitle') }, [t])

  // Al mediodía: con la fecha sola, en América se vería el día anterior.
  const date = formatDate(`${AGREEMENT_VERSION}T12:00:00`, getLang())
  const sections = t('agreement.sections', { returnObjects: true, days: MESSAGE_DAYS })

  return (
    <article className="agreement">
      <h1>{t('agreement.title')}</h1>
      <p className="agreement-date">{t('agreement.updated', { date })}</p>
      <p>{t('agreement.intro')}</p>

      {sections.map(({ title, clauses }, section) => (
        <section key={title}>
          <h2>{section + 1}. {title}</h2>
          {clauses.map((clause, i) => (
            <p key={clause} className="agreement-clause">
              <span>{section + 1}.{i + 1}</span> <span>{clause}</span>
            </p>
          ))}
        </section>
      ))}
    </article>
  )
}

export default Agreement
