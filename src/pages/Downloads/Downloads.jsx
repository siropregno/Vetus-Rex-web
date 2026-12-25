import React, { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { DOWNLOADS, FREE_SPACE_GB, LINUX_MIN } from '../../lib/downloads'
import windowsIcon from '../../assets/os-windows.png'
import linuxIcon from '../../assets/os-linux.png'
import './Downloads.css'

const ICONS = { windows: windowsIcon, linux: linuxIcon }
const DISTROS = Object.entries(LINUX_MIN).map(([name, version]) => `${name} ${version}`).join(', ')

const Downloads = () => {
  const { t } = useTranslation()

  useEffect(() => { document.title = t('downloads.pageTitle') }, [t])

  return (
    <>
      <div className="content-header">
        <h1 className="content-header-title">{t('downloads.title')}</h1>
        <p className="content-header-subtitle">{t('downloads.subtitle')}</p>
      </div>

      <div className="content-body">
        <div className="downloads-list">
          {DOWNLOADS.map(({ os, name, url }) => (
            <section key={os} className="download-card">
              <img src={ICONS[os]} alt="" className="download-icon" width="72" height="72" />
              <h2 className="download-name">{name}</h2>
              <p className="download-desc">{t(`downloads.${os}`)}</p>
              <a href={url} className="button-a download-button" aria-label={t('downloads.buttonFor', { os: name })}>
                {t('downloads.button')}
              </a>
              <div className="download-needs">
                <dl>
                  <dt>{t('downloads.systemLabel')}</dt>
                  <dd>{t(`downloads.system.${os}`, { distros: DISTROS })}</dd>
                  <dt>{t('downloads.graphicsLabel')}</dt>
                  <dd>{t('downloads.graphics')}</dd>
                  <dt>{t('downloads.spaceLabel')}</dt>
                  <dd>{t('downloads.space', { gb: FREE_SPACE_GB })}</dd>
                </dl>
                <p>{t(`downloads.note.${os}`)}</p>
              </div>
            </section>
          ))}
          <ul className="downloads-general">
            {t('downloads.general', { returnObjects: true }).map((note) => <li key={note}>{note}</li>)}
          </ul>
        </div>
      </div>
    </>
  )
}

export default Downloads
