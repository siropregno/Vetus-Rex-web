import React, { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import DOMPurify from 'dompurify'
import { getLatestNews } from '../../lib/database'
import NewsCard from '../../Components/NewsCard/NewsCard'
import Separator from '../../Components/Separator/Separator'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faDiscord } from '@fortawesome/free-brands-svg-icons'
import { faCrosshairs, faEarthAmericas, faGift } from '@fortawesome/free-solid-svg-icons'
import { langPath } from '../../utils/helpers'
import { DISCORD_URL } from '../../lib/discord'
import logger from '../../utils/logger'
import bannerImage from '../../assets/portada.webp'
import './Home.css'

const Home = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [latestNews, setLatestNews] = useState([])
  const [newsLoading, setNewsLoading] = useState(true)

  useEffect(() => { document.title = t('home.pageTitle') }, [t])

  useEffect(() => {
    const fetchLatestNews = async () => {
      setNewsLoading(true)
      const { data, error } = await getLatestNews(3)

      if (error) {
        logger.error('Error fetching latest news for home:', error)
      } else {
        setLatestNews(data || [])
      }

      setNewsLoading(false)
    }

    fetchLatestNews()
  }, [])

  return (
    <div className="home">
      <section className="home-banner">
        <div className="home-banner-bg" style={{ backgroundImage: `url(${bannerImage})` }} />
        <div className="home-banner-overlay" />
        <div className="home-banner-inner">
          <div className="home-banner-content">
            <h1 className="home-banner-title" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(t('home.bannerTitle').replace('<accent>', '<span class="color-acc">').replace('</accent>', '</span>')) }} />
            <p className="home-banner-text">
              {t('home.bannerText')}
            </p>
            <div className="home-banner-actions">
              <Link to={langPath('/downloads')} className="button-a">
                {t('home.bannerCta')}
              </Link>
              <a href={DISCORD_URL} className="button-b" target="_blank" rel="noopener noreferrer">
                <FontAwesomeIcon icon={faDiscord} /> Discord
              </a>
            </div>
          </div>
        </div>
      </section>

      <div className="home-container">
        <Separator items={[
          { icon: faCrosshairs, label: t('home.epicCombat'), desc: t('home.epicCombatDesc') },
          { icon: faEarthAmericas, label: t('home.vastWorld'), desc: t('home.vastWorldDesc') },
          { icon: faGift, label: t('home.amazingRewards'), desc: t('home.amazingRewardsDesc') },
        ]} />

        <section className="home-news">
          <div className="home-news-header">
            <h2 className="home-news-title">{t('home.latestNews')}</h2>
            <button className="text-link" onClick={() => { navigate(langPath('/news')) }}>
              {t('home.viewAll')}
            </button>
          </div>

          {newsLoading ? (
            <div className="home-news-loading">
              <p>{t('home.loadingNews')}</p>
            </div>
          ) : latestNews.length === 0 ? (
            <div className="home-news-empty">
              <p>{t('home.noNews')}</p>
            </div>
          ) : (
            <div className="home-news-grid">
              {latestNews.map(article => (
                <NewsCard key={article.id} news={article} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export default Home
