import { button, COLOR, escapeHtml, excerpt, FONT_TITLE, layout, row, SITE_URL, title } from "../_shared/email.ts";

export type NewsLang = "en" | "es" | "de";

// Los mismos colores y nombres que en la web (NEWS_TAGS y "tags" en src/i18n): emails.test.js avisa si cambian.
export const TAG_COLORS: Record<string, string> = {
  update: "#3b82f6",
  patch: "#8b5cf6",
  event: "#f59e0b",
  announcement: "#ef4444",
  community: "#10b981",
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

/** Un color mezclado sobre otro: los correos no entienden color-mix(). */
const mix = (color: string, base: string, amount: number): string =>
  "#" + [1, 3, 5].map((i) => {
    const [a, b] = [color, base].map((hex) => parseInt(hex.slice(i, i + 2), 16));
    return Math.round(a * amount + b * (1 - amount)).toString(16).padStart(2, "0");
  }).join("");

export function buildEmailHtml(article: {
  id: string;
  title: string;
  tag: string;
  content: string;
  cover_image_url: string | null;
}, lang: NewsLang): string {
  const texts = TEXTS[lang];
  const color = TAG_COLORS[article.tag] || COLOR.muted;
  const subject = escapeHtml(article.title);
  const cover = article.cover_image_url
    ? row(`<img src="${escapeHtml(article.cover_image_url)}" alt="" width="534" style="display: block; width: 100%; max-width: 534px; height: auto; border: 1px solid ${COLOR.line};" />`)
    : "";
  const tag = `<span style="display: inline-block; padding: 3px 10px; background-color: ${mix(color, COLOR.slot, 0.1)}; border: 1px solid ${mix(color, COLOR.panel, 0.35)}; border-radius: 2px; font-family: ${FONT_TITLE}; font-size: 14px; font-variant: small-caps; letter-spacing: 1.5px; line-height: 1.4; color: ${color};">${escapeHtml(texts.tags[article.tag] || article.tag)}</span>`;

  return layout({
    lang,
    subject,
    rows: cover
      + row(tag, "padding-bottom: 12px;")
      + row(title(subject), "padding-bottom: 12px;")
      + row(escapeHtml(excerpt(article.content, 150)))
      + row(button(`${SITE_URL}/${lang}/news/${encodeURIComponent(article.id)}`, texts.read)),
    footer: `<a href="${SITE_URL}/${lang}/profile?tab=options" target="_blank" style="color: ${COLOR.muted}; text-decoration: underline;">${texts.stop}</a><br />`,
  });
}
