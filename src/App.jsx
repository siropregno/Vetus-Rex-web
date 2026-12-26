import './App.css'
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet, useParams, useLocation } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next'
import { useEffect, lazy, Suspense } from 'react'
import { AuthProvider } from './contexts/AuthContext'
import ErrorBoundary from './Components/ErrorBoundary/ErrorBoundary'
import Navbar from './Components/Navbar/Navbar'
import Profile from './pages/profile/Profile'
import Home from './pages/Home/Home'
import Login from './pages/Login/Login'
import Register from './pages/Register/Register'
import News from './pages/News/News'
import Ranking from './pages/Ranking/Ranking'
import Gallery from './pages/Gallery/Gallery'
import Downloads from './pages/Downloads/Downloads'
import NewsDetail from './pages/News/NewsDetail'
import NewsCreate from './pages/News/NewsCreate'
import PatchNotes from './pages/PatchNotes/PatchNotes'
import Forum from './pages/Forum/Forum'
import ForumCategory from './pages/Forum/ForumCategory'
import ForumDetail from './pages/Forum/ForumDetail'
import ForumCreate from './pages/Forum/ForumCreate'
import ForumRules from './pages/Forum/ForumRules'
import AdminLayout from './pages/Admin/AdminLayout'
import AdminDashboard from './pages/Admin/AdminDashboard'
import AdminUsers from './pages/Admin/AdminUsers'
import AdminUserDetail from './pages/Admin/AdminUserDetail'
import AdminLog from './pages/Admin/AdminLog'
import AdminTickets from './pages/Admin/AdminTickets'
import AdminTicketDetail from './pages/Admin/AdminTicketDetail'
import Agreement from './pages/Agreement/Agreement'
import AgreementGate from './Components/AgreementGate/AgreementGate'
import ChangePassword from './pages/ChangePassword/ChangePassword'
import ResetPassword from './pages/ResetPassword/ResetPassword'
import Support from './pages/Support/Support'
import SupportCreate from './pages/Support/SupportCreate'
import SupportDetail from './pages/Support/SupportDetail'
import NotFound from './pages/NotFound/NotFound'
import { SUPPORTED_LANGS, getLang, wikiUrl } from './utils/helpers'
import { STUDIO_URL } from './lib/studio'
import { DISCORD_URL } from './lib/discord'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faEnvelope, faLocationDot } from '@fortawesome/free-solid-svg-icons'
import { faDiscord, faXTwitter, faInstagram, faYoutube } from '@fortawesome/free-brands-svg-icons'

// El companion para el celular: aparte, para no sumarle peso al resto de la web.
const Companion = lazy(() => import('./pages/Companion/Companion'))

function LangLayout() {
  const { lang } = useParams()
  const { i18n } = useTranslation()

  useEffect(() => {
    if (SUPPORTED_LANGS.includes(lang) && i18n.language !== lang) {
      i18n.changeLanguage(lang)
    }
  }, [lang, i18n])

  if (!SUPPORTED_LANGS.includes(lang)) {
    return <Navigate to={`/${getLang()}`} replace />
  }

  return <Outlet />
}

// Enlace corto a la lista de amigos (la misma del juego): la pestaña Amigos del perfil.
function FriendsRedirect() {
  const { lang } = useParams()
  return <Navigate to={`/${lang}/profile?tab=friends`} replace />
}

function ContentZoneLayout() {
  return (
    <div className="content-zone">
      <Outlet />
    </div>
  )
}

function AppContent() {
  const { t } = useTranslation()
  const location = useLocation()
  const isAdmin = /^\/[a-z]{2}\/admin/.test(location.pathname)
  // El companion es una app de pantalla completa: sin la barra ni el pie de la web.
  const isCompanion = /^\/[a-z]{2}\/companion\/?$/.test(location.pathname)

  return (
    <div className="app">
      {!isCompanion && <Navbar />}
      <main>
          <Routes>
            <Route path="/" element={<Navigate to={`/${getLang()}`} replace />} />
            <Route path="/companion" element={<Navigate to={`/${getLang()}/companion`} replace />} />
            <Route path="/:lang" element={<LangLayout />}>
              <Route path="admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboard />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="users/:userId" element={<AdminUserDetail />} />
                <Route path="log" element={<AdminLog />} />
                <Route path="support" element={<AdminTickets />} />
                <Route path="support/:id" element={<AdminTicketDetail />} />
              </Route>
              <Route path="companion" element={<Suspense fallback={null}><Companion /></Suspense>} />
              <Route element={<ContentZoneLayout />}>
                <Route index element={<Home />} />
                <Route path="profile" element={<Profile />} />
                <Route path="friends" element={<FriendsRedirect />} />
                <Route path="login" element={<Login />} />
                <Route path="register" element={<Register />} />
                <Route path="change-password" element={<ChangePassword />} />
                <Route path="reset-password" element={<ResetPassword />} />
                <Route path="news" element={<News />} />
                <Route path="ranking" element={<Ranking />} />
                <Route path="gallery" element={<Gallery />} />
                <Route path="downloads" element={<Downloads />} />
                <Route path="news/create" element={<NewsCreate />} />
                <Route path="news/edit/:id" element={<NewsCreate />} />
                <Route path="news/:id" element={<NewsDetail />} />
                <Route path="patch-notes" element={<PatchNotes />} />
                <Route path="forum" element={<Forum />} />
                <Route path="forum/rules" element={<ForumRules />} />
                <Route path="forum/create" element={<ForumCreate />} />
                <Route path="forum/edit/:id" element={<ForumCreate />} />
                <Route path="forum/category/:category" element={<ForumCategory />} />
                <Route path="forum/:id" element={<ForumDetail />} />
                <Route path="support" element={<Support />} />
                <Route path="support/create" element={<SupportCreate />} />
                <Route path="terms" element={<Agreement />} />
                <Route path="support/:id" element={<SupportDetail />} />
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
      </main>
      {!isAdmin && !isCompanion && (
        <footer>
          <div className="footer">
            <div className="footer-inner">
            <div className="footer-col">
                <h3 className="footer-heading">{t('footer.followUs')}</h3>
                <div className="footer-socials">
                  <a href={DISCORD_URL} className="icon-btn" target="_blank" rel="noopener noreferrer" aria-label="Discord"><FontAwesomeIcon icon={faDiscord} /></a>
                  <a href="https://x.com/vetusrex" className="icon-btn" target="_blank" rel="noopener noreferrer" aria-label="X / Twitter"><FontAwesomeIcon icon={faXTwitter} /></a>
                  <a href="https://instagram.com/vetusrexofficial" className="icon-btn" target="_blank" rel="noopener noreferrer" aria-label="Instagram"><FontAwesomeIcon icon={faInstagram} /></a>
                  <a href="https://youtube.com/@vetusrexofficial" className="icon-btn" target="_blank" rel="noopener noreferrer" aria-label="YouTube"><FontAwesomeIcon icon={faYoutube} /></a>
                </div>
              </div>
              <div className="footer-col">
                <h3 className="footer-heading">{t('footer.contact')}</h3>
                <div className="footer-contact">
                  <p><FontAwesomeIcon icon={faEnvelope} /> contact@vetusrex.online</p>
                  <p><FontAwesomeIcon icon={faLocationDot} /> Buenos Aires, Argentina</p>
                </div>
              </div>
              <div className="footer-col">
                <h3 className="footer-heading">Links</h3>
                <nav className="footer-links">
                  <a href={`/${getLang()}`}>{t('nav.home')}</a>
                  <a href={`/${getLang()}/news`}>{t('nav.news')}</a>
                  <a href={`/${getLang()}/patch-notes`}>{t('patchNotes.title')}</a>
                  <a href={`/${getLang()}/ranking`}>{t('nav.ranking')}</a>
                  <a href={`/${getLang()}/gallery`}>{t('nav.gallery')}</a>
                  <a href={`/${getLang()}/forum`}>{t('nav.forum')}</a>
                  <a href={wikiUrl()} target="_blank" rel="noopener noreferrer">{t('nav.wiki')}</a>
                  <a href={`/${getLang()}/companion`}>{t('companion.title')}</a>
                  <a href={`/${getLang()}/support`}>{t('nav.support')}</a>
                  <a href={`/${getLang()}/terms`}>{t('agreement.title')}</a>
                </nav>
              </div>
            </div>
            <div className="footer-bottom">
              <p className="footer-copy">
                <Trans i18nKey="footer.rights" components={{ studio: <a href={STUDIO_URL} target="_blank" rel="noopener noreferrer" /> }} />
              </p>
            </div>
          </div>
        </footer>
      )}
      <AgreementGate />
    </div>
  )
}

function App() {
  return (
    <ErrorBoundary>
    <AuthProvider>
      <Router>
        <AppContent />
      </Router>
    </AuthProvider>
    </ErrorBoundary>
  )
}

export default App
