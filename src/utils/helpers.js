import i18n from '../i18n/i18n'
import { faShieldHalved, faComments, faPalette, faMugHot, faBug, faLightbulb, faUserShield, faGamepad, faEllipsis } from '@fortawesome/free-solid-svg-icons'

export const SUPPORTED_LANGS = ['en', 'es', 'de']

export const getLang = () => {
  const seg = window.location.pathname.split('/')[1]
  if (SUPPORTED_LANGS.includes(seg)) return seg
  const detected = (i18n.resolvedLanguage || i18n.language || 'en').substring(0, 2)
  return SUPPORTED_LANGS.includes(detected) ? detected : 'en'
}

export const langPath = (path) => `/${getLang()}${path}`

/**
 * Where to go after signing in or up: the ?next= of the page, only when it is a page of this site
 * (one "/" and then plain path characters, an optional plain query), so a link can't send the
 * player to another site. Anything else goes to the fallback (the home page).
 */
const SAFE_NEXT = /^\/(?![/\\])[\w\-./]*(\?[\w\-.=&%]*)?$/
export const nextPath = (search, fallback = langPath('/')) => {
  const next = new URLSearchParams(search).get('next')
  return next && SAFE_NEXT.test(next) ? next : fallback
}

/** A link to `path` that keeps `next` (a path of this site) so the next page can send the player back. */
export const withNext = (path, next) => (next ? `${path}?next=${encodeURIComponent(next)}` : path)

/**
 * The game wiki lives on its own site: Spanish at the root, English under /en/
 * (no German yet, so German goes to English).
 */
export const WIKI_URL = 'https://wiki.vetusrex.online'
export const wikiUrl = (lang = getLang()) => (lang === 'es' ? `${WIKI_URL}/` : `${WIKI_URL}/en/`)

/**
 * Strip HTML tags from a string and return plain text
 */
export const stripHtml = (html) => {
  if (!html) return ''
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return doc.body.textContent || ''
}

/**
 * Truncate text to a max length, adding ellipsis if needed
 */
export const truncateText = (text, maxLength = 150) => {
  if (!text) return ''
  if (text.length <= maxLength) return text
  return text.substring(0, maxLength).trimEnd() + '...'
}

/**
 * Format a date string into a readable format
 */
export const formatDate = (dateString, locale) => {
  if (!dateString) return ''
  const date = new Date(dateString)
  return date.toLocaleDateString(locale || undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

/**
 * Check if a profile is admin
 */
export const isProfileAdmin = (profile) => profile?.role === 'admin'
export const isProfileModerator = (profile) => profile?.role === 'moderator'
export const isProfileStaff = (profile) => profile?.role === 'admin' || profile?.role === 'moderator'
export const canAccessAdmin = (profile) => isProfileStaff(profile)

export const ROLE_COLORS = {
  user: '#b8a694',
  moderator: '#8fb0cf',
  admin: '#ff7221',
}

export const ROLE_LABELS = {
  user: 'admin.roles.user',
  moderator: 'admin.roles.moderator',
  admin: 'admin.roles.admin',
}

export const isUserBanned = (profile) => {
  if (!profile?.banned_until) return false
  return new Date(profile.banned_until) > new Date()
}

export const getBanExpiry = (profile) => {
  if (!profile?.banned_until) return null
  return new Date(profile.banned_until)
}

export const isBanPermanent = (profile) => {
  if (!profile?.banned_until) return false
  return new Date(profile.banned_until).getFullYear() >= 9000
}

/**
 * Get display name for a profile
 */
export const getAuthorName = (profile) => profile?.username || 'Unknown'

/**
 * News tag definitions with labels and colors
 */
export const RANKING_TAGS = {
  gold: { label: 'rankingTags.gold', color: '#ffd966' },
  experience: { label: 'rankingTags.experience', color: '#8fb0cf' },
  duels: { label: 'rankingTags.duels', color: '#ed3b2b' },
}

/**
 * Languages an article is authored in. Mirrors SUPPORTED_LANGS but kept
 * separate so the news schema and the site's UI languages can diverge later.
 */
export const NEWS_LANGS = ['en', 'es', 'de']

/**
 * Resolve the localized title + content for a news article.
 *
 * Articles store per-language text in `title_i18n` / `content_i18n` JSONB
 * ({ en, es, de }). Legacy rows only had flat `title` / `content` (English);
 * the DB migration backfills those into the `en` slot, but we keep the flat
 * columns as a last-resort fallback so a half-migrated row never renders blank.
 *
 * Resolution order per field: requested lang → English → first non-empty
 * language → legacy flat column → ''.
 *
 * @param {object} article  A news row from the DB.
 * @param {string} lang     Target language code (defaults to current site lang).
 * @returns {{ title: string, content: string }}
 */
export const getLocalizedNews = (article, lang = getLang()) => {
  if (!article) return { title: '', content: '' }

  const pick = (map, flat) => {
    if (map && typeof map === 'object') {
      if (map[lang]?.trim()) return map[lang]
      if (map.en?.trim()) return map.en
      for (const code of NEWS_LANGS) {
        if (map[code]?.trim()) return map[code]
      }
    }
    return flat || ''
  }

  return {
    title: pick(article.title_i18n, article.title),
    content: pick(article.content_i18n, article.content),
  }
}

export const NEWS_TAGS = {
  update: { label: 'tags.update', color: '#8fb0cf' },
  patch: { label: 'tags.patch', color: '#e094f2' },
  event: { label: 'tags.event', color: '#ff8f00' },
  announcement: { label: 'tags.announcement', color: '#ed3b2b' },
  community: { label: 'tags.community', color: '#4cdb42' },
}

export const FORUM_CATEGORIES = {
  welcome: { label: 'forumCategories.welcome', desc: 'forumCategories.welcomeDesc', color: '#4cdb42', icon: faShieldHalved },
  general: { label: 'forumCategories.general', desc: 'forumCategories.generalDesc', color: '#8fb0cf', icon: faComments },
  images: { label: 'forumCategories.images', desc: 'forumCategories.imagesDesc', color: '#e094f2', icon: faPalette },
  tavern: { label: 'forumCategories.tavern', desc: 'forumCategories.tavernDesc', color: '#ff8f00', icon: faMugHot },
  support: { label: 'forumCategories.support', desc: 'forumCategories.supportDesc', color: '#ed3b2b', icon: faGamepad },
}

export const timeAgo = (dateString) => {
  if (!dateString) return ''
  const now = new Date()
  const date = new Date(dateString)
  const seconds = Math.floor((now - date) / 1000)

  if (seconds < 60) return 'justNow'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return { key: 'minutesAgo', count: minutes }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return { key: 'hoursAgo', count: hours }
  const days = Math.floor(hours / 24)
  return { key: 'daysAgo', count: days }
}

export const TICKET_TAGS = {
  bug: { label: 'support.tags.bug', color: '#ed3b2b', icon: faBug },
  feature_request: { label: 'support.tags.featureRequest', color: '#e094f2', icon: faLightbulb },
  account_issue: { label: 'support.tags.accountIssue', color: '#ff8f00', icon: faUserShield },
  gameplay: { label: 'support.tags.gameplay', color: '#8fb0cf', icon: faGamepad },
  other: { label: 'support.tags.other', color: '#b8a694', icon: faEllipsis },
}

export const TICKET_STATUSES = {
  open: { label: 'support.status.open', color: '#8fb0cf' },
  in_progress: { label: 'support.status.inProgress', color: '#ff8f00' },
  resolved: { label: 'support.status.resolved', color: '#4cdb42' },
  closed: { label: 'support.status.closed', color: '#b8a694' },
}

export const TICKET_PRIORITIES = {
  low: { label: 'support.priority.low', color: '#b8a694' },
  normal: { label: 'support.priority.normal', color: '#8fb0cf' },
  high: { label: 'support.priority.high', color: '#ff8f00' },
  critical: { label: 'support.priority.critical', color: '#ed3b2b' },
}
