// El aspecto de todos los emails: los colores, el panel y los botones de la web (src/index.css), escritos
// con lo que entienden los programas de correo (tablas y estilos en línea). La letra de los títulos de la
// web no se puede usar en un email: va Georgia en versalitas.

export const SITE_URL = "https://vetusrex.online";

export const FONT = "'Candara', 'Optima', 'Gill Sans', 'Segoe UI', system-ui, sans-serif";
export const FONT_TITLE = "Georgia, 'Palatino Linotype', 'Book Antiqua', Palatino, serif";

export const COLOR = {
  night: "#050403",
  panel: "#16130f",
  slot: "#0a0907",
  line: "#2e2a22",
  bronze: "#d5ae6c",
  bronzeDark: "#6d5030",
  bone: "#e8dbbd",
  text: "#d8d4cb",
  muted: "#8c8170",
};

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** El texto de un contenido con formato, cortado a lo que entra en un resumen. */
export function excerpt(html: string, maxLength: number): string {
  const text = html
    .replace(/<br[^>]*>|<\/(p|h[1-6]|li|div|blockquote)>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  return text.length <= maxLength ? text : text.slice(0, maxLength).trimEnd() + "...";
}

/** Un renglón del panel. */
export const row = (content: string, style = ""): string => `
          <tr>
            <td align="center" style="padding: 0 32px 24px; font-family: ${FONT}; font-size: 16px; line-height: 1.6; color: ${COLOR.text}; ${style}">${content}</td>
          </tr>`;

export const title = (text: string): string =>
  `<h1 style="margin: 0; font-family: ${FONT_TITLE}; font-size: 22px; font-weight: 400; font-variant: small-caps; letter-spacing: 0.5px; line-height: 1.25; color: ${COLOR.bronze};">${text}</h1>`;

/** El botón naranja de la web, con su aro de bronce. */
export const button = (url: string, text: string): string => `
              <table role="presentation" cellpadding="0" cellspacing="0" align="center">
                <tr>
                  <td align="center" bgcolor="#e8601a" style="border-radius: 999px; mso-padding-alt: 10px 28px;">
                    <a href="${url}" target="_blank" style="display: inline-block; padding: 9px 28px 10px; border: 2px solid #c9a063; border-radius: 999px; background-color: #e8601a; background-image: linear-gradient(180deg, #ff9b52 0%, #e8601a 55%, #b0440e 100%); box-shadow: 0 0 0 2px #090706, 0 0 0 3px ${COLOR.bronzeDark}; font-family: ${FONT_TITLE}; font-size: 16px; font-weight: 700; font-variant: small-caps; letter-spacing: 1.5px; line-height: 1.2; color: #fff7ea; text-decoration: none; text-shadow: 0 1px 0 rgba(0, 0, 0, 0.6);">${text}</a>
                  </td>
                </tr>
              </table>`;

/** La página del email: el logo, la línea de bronce de la barra de la web y el panel con los renglones. */
export const layout = ({ lang, subject, rows, footer = "" }: { lang: string; subject: string; rows: string; footer?: string }): string => `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <meta name="supported-color-schemes" content="dark" />
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: ${COLOR.night};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${COLOR.night}" style="background-color: ${COLOR.night};">
    <tr>
      <td align="center" style="padding: 32px 16px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width: 100%; max-width: 600px;">
          <tr>
            <td align="center" style="padding: 0 0 24px; border-bottom: 1px solid ${COLOR.bronzeDark};">
              <a href="${SITE_URL}" target="_blank"><img src="${SITE_URL}/logo.png" alt="Vetus Rex" width="200" style="display: block; width: 200px; height: auto; border: 0;" /></a>
            </td>
          </tr>
          <tr><td style="height: 24px; font-size: 0; line-height: 0;">&nbsp;</td></tr>
        </table>
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="${COLOR.panel}" style="width: 100%; max-width: 600px; background-color: ${COLOR.panel}; background-image: linear-gradient(180deg, #1e1b17 0%, #100e0b 100%); border: 1px solid ${COLOR.line}; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.09);">
          <tr><td style="height: 32px; font-size: 0; line-height: 0;">&nbsp;</td></tr>${rows}
          <tr><td style="height: 8px; font-size: 0; line-height: 0;">&nbsp;</td></tr>
        </table>
        <p style="margin: 24px 0 0; font-family: ${FONT}; font-size: 13px; line-height: 1.8; color: ${COLOR.muted};">${footer}&copy; TikiTiki Studios</p>
      </td>
    </tr>
  </table>
</body>
</html>
`;
