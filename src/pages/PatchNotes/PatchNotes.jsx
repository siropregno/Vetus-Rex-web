import React, { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { fetchPatchNotes, pickText, PATCH_SECTIONS } from '../../lib/patchNotes'
import { formatDate, getLang } from '../../utils/helpers'
import logger from '../../utils/logger'
import './PatchNotes.css'

const PAGE_SIZE = 10

const PatchNotes = () => {
  const { t } = useTranslation()
  const lang = getLang()

  const [releases, setReleases] = useState([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [shown, setShown] = useState(PAGE_SIZE)

  const load = useCallback(async () => {
    setLoading(true)
    const { data, error } = await fetchPatchNotes()
    if (error) logger.error('Error loading patch notes:', error)
    setReleases(data || [])
    setFailed(Boolean(error))
    setLoading(false)
  }, [])

  useEffect(() => { document.title = t('patchNotes.pageTitle') }, [t])
  useEffect(() => { load() }, [load])

  return (
    <>
      <div className="content-header">
        <h1 className="content-header-title">{t('patchNotes.title')}</h1>
        <p className="content-header-subtitle">{t('patchNotes.subtitle')}</p>
      </div>

      <div className="content-body">
        {loading ? (
          <div className="empty-state">
            <p>{t('patchNotes.loading')}</p>
          </div>
        ) : failed ? (
          <div className="patch-notes-error">
            <p>{t('patchNotes.failedToLoad')}</p>
            <button className="button-a" onClick={load}>{t('news.retry')}</button>
          </div>
        ) : releases.length === 0 ? (
          <div className="empty-state">
            <p>{t('patchNotes.empty')}</p>
          </div>
        ) : (
          <div className="patch-notes-list">
            {releases.slice(0, shown).map((release) => (
              <article key={release.build} className="patch-release">
                <header className="patch-release-header">
                  <h2 className="patch-release-version">{release.version} (build {release.build})</h2>
                  <time className="patch-release-date" dateTime={release.date}>{formatDate(release.date, lang)}</time>
                </header>
                {PATCH_SECTIONS.filter((section) => release[section].length > 0).map((section) => (
                  <section key={section} className="patch-section">
                    <h3 className="patch-section-title">{t(`patchNotes.${section}`)}</h3>
                    <ul>
                      {release[section].map((line, i) => <li key={i}>{pickText(line, lang)}</li>)}
                    </ul>
                  </section>
                ))}
              </article>
            ))}
            {shown < releases.length && (
              <button className="button-b patch-notes-more" onClick={() => setShown(shown + PAGE_SIZE)}>
                {t('news.loadMore')}
              </button>
            )}
          </div>
        )}
      </div>
    </>
  )
}

export default PatchNotes
