import { button, card, COLOR, escapeHtml, excerpt, layout, row, SITE_URL, tag, title } from "../_shared/email.ts";

export type NewsLang = "en" | "es" | "de";

// Los mismos colores y nombres que en la web (NEWS_TAGS y "tags" en src/i18n): emails.test.js avisa si cambian.
export const TAG_COLORS: Record<string, string> = {
  update: "#8fb0cf",
  patch: "#e094f2",
  event: "#ff8f00",
  announcement: "#ed3b2b",
  community: "#4cdb42",
};

export const TEXTS: Record<NewsLang, { tags: Record<string, string>; read: string; stop: string }> = {
  en: {
    tags: { update: "Update", patch: "Patch", event: "Event", announcement: "Announcement", community: "Community" },
    read: "Read article",
    stop: "Stop receiving these emails",
  },
  es: {
    tags: { update: "Actualización", patch: "Parche", event: "Evento", announcement: "Anuncio", community: "Comunidad" },
    read: "Leer artículo",
    stop: "Dejar de recibir estos emails",
  },
  de: {
    tags: { update: "Update", patch: "Patch", event: "Event", announcement: "Ankündigung", community: "Community" },
    read: "Artikel lesen",
    stop: "Diese E-Mails abbestellen",
  },
};

export function buildEmailHtml(article: {
  id: string;
  title: string;
  tag: string;
  content: string;
  cover_image_url: string | null;
}, lang: NewsLang): string {
  const texts = TEXTS[lang];
  const subject = escapeHtml(article.title);

  return layout({
    lang,
    subject,
    body: card(
      row(tag(escapeHtml(texts.tags[article.tag] || article.tag), TAG_COLORS[article.tag] || COLOR.textSoft), "padding-bottom: 12px;")
        + row(title(subject), "padding-bottom: 12px;")
        + row(escapeHtml(excerpt(article.content, 150)), `color: ${COLOR.muted};`)
        + row(button(`${SITE_URL}/${lang}/news/${encodeURIComponent(article.id)}`, texts.read, "left")),
      article.cover_image_url && escapeHtml(article.cover_image_url),
    ),
    footer: `<a href="${SITE_URL}/${lang}/profile?tab=options" target="_blank" style="color: ${COLOR.muted}; text-decoration: underline;">${texts.stop}</a><br />`,
  });
}
