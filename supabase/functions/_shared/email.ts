// El aspecto de todos los emails: las piezas de la interfaz del juego, como en la web, armadas con lo que
// entienden los programas de correo (tablas, estilos en línea e imágenes). Los colores y las medidas salen de
// game_ui.ts, que escribe scripts/game_ui.py: acá no se escribe ninguno a mano.
//
// Lo que no todos muestran, y qué queda en su lugar:
//   las fuentes del juego (Gmail, Outlook)   Georgia en versalitas y Segoe UI
//   el brillo del marco (Outlook)            el mismo marco en dorado liso
//   las imágenes de fondo (Outlook de Windows, o con las imágenes bloqueadas)   el color liso de cada pieza
import { GAME } from "./game_ui.ts";

export const SITE_URL = "https://vetusrex.online";
const ART = `${SITE_URL}/game-ui/email-`;

export const COLOR = GAME.color;
export const FONT = GAME.font;
const TITLE = `font-family: ${GAME.fontTitle}; font-weight: 700; font-variant: small-caps; text-shadow: ${GAME.titleShadow};`;
const TEXT = `font-family: ${FONT}; font-size: 15px; line-height: 1.6; color: ${COLOR.text};`;
const TABLE = `role="presentation" cellpadding="0" cellspacing="0" border="0"`;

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

/** Un renglón de una ventana o de una tarjeta. */
export const row = (content: string, style = ""): string => `
                <tr>
                  <td style="padding: 0 24px 24px; ${TEXT} ${style}">${content}</td>
                </tr>`;

export const title = (text: string): string =>
  `<h1 style="margin: 0; ${TITLE} font-size: 22px; line-height: 1.25; color: ${COLOR.gold};">${text}</h1>`;

type Capsule = { height: number; cap: number; color: string };

/** Una cápsula del juego: las dos puntas y el centro, que se repite hasta donde llega el texto. */
const capsule = (name: string, { height, cap, color }: Capsule, content: string, align: string, wrap = (tip: string) => tip): string => {
  const tip = (side: string) => `<td width="${cap}" style="width: ${cap}px; font-size: 0; line-height: 0;">${wrap(`<img src="${ART}${name}-${side}.png" alt="" width="${cap}" height="${height}" style="display: block; border: 0;" />`)}</td>`;
  return `
                    <table ${TABLE} align="${align}"${align === "left" ? "" : ` style="margin: 0 auto;"`}>
                      <tr>
                        ${tip("left")}
                        <td height="${height}" align="center" bgcolor="${color}" background="${ART}${name}-middle.png" style="height: ${height}px; background: ${color} url('${ART}${name}-middle.png') repeat-x; white-space: nowrap;">${content}</td>
                        ${tip("right")}
                      </tr>
                    </table>`;
};

/** El botón de brasa del juego. */
export const button = (url: string, text: string, align = "center"): string => {
  const { height, size, text: color } = GAME.button;
  return capsule(
    "button", GAME.button,
    `<a href="${url}" target="_blank" style="display: block; padding: 0 4px; font-family: ${FONT}; font-size: ${size}; line-height: ${height}px; color: ${color}; text-decoration: none;">${text}</a>`,
    align,
    // las puntas también se aprietan, pero un lector de pantalla no las nombra
    (tip) => `<a href="${url}" target="_blank" tabindex="-1" aria-hidden="true" style="text-decoration: none;">${tip}</a>`,
  );
};

/** La etiqueta de una noticia: la placa del juego con el texto de su color. */
export const tag = (text: string, color: string): string =>
  capsule("plaque", GAME.plaque, `<span style="${TITLE} font-size: 14px; line-height: ${GAME.plaque.height}px; color: ${color};">${text}</span>`, "left");

/** El hueco oscuro de adentro de una ventana. */
export const inset = (content: string): string =>
  `<div style="padding: 14px 16px; background-color: ${GAME.inset}; border: 1px solid ${COLOR.panel}; border-radius: 2px;">${content}</div>`;

const EMPTY = "font-size: 0; line-height: 0;";
type Line = { color: string; sheen?: string };
const face = ({ color, sheen }: Line): string => `background: ${sheen ?? color};`;

/** Una ventana del juego: el cuero con su sombra y el marco de oro. */
export const gameWindow = (rows: string): string => {
  const { corner, border, shade, frame } = GAME;
  const inner = corner - frame.left.length;
  const cornerCell = (at: string) => `<td colspan="${frame.left.length + 1}" width="${corner}" height="${corner}" style="${EMPTY}"><img src="${ART}corner-${at}.png" alt="" width="${corner}" height="${corner}" style="display: block; border: 0;" /></td>`;
  const across = (lines: Line[]) => lines.map((line) => `<table ${TABLE} width="100%"><tr><td height="1" bgcolor="${line.color}" style="height: 1px; ${EMPTY} ${face(line)}"></td></tr></table>`).join("");
  const down = (lines: Line[]) => lines.map((line) => `<td width="1" bgcolor="${line.color}" style="width: 1px; ${EMPTY} ${face(line)}"></td>`);
  const gap = `<td width="${inner}" style="width: ${inner}px; ${EMPTY}"></td>`;
  // La sombra: cuatro tiras que se repiten, por dentro del marco
  const strip = (side: string, repeat: string, at: string) => `<div style="background: url('${ART}shade-${side}.png') ${repeat} ${at};">`;
  return `
        <table ${TABLE} width="600" bgcolor="${COLOR.panel}" background="${ART}leather.jpg" style="width: 100%; max-width: 600px; background: ${COLOR.panel} url('${ART}leather.jpg');">
          <tr>
            <td>
              ${strip("top", "repeat-x", `0 ${border}px`)}${strip("bottom", "repeat-x", "0 100%")}${strip("left", "repeat-y", "0 0")}${strip("right", "repeat-y", "100% 0")}
              <table ${TABLE} width="100%">
                <tr>
                  ${cornerCell("tl")}
                  <td valign="top" style="${EMPTY}">${across(frame.top)}</td>
                  ${cornerCell("tr")}
                </tr>
                <tr>
                  ${down(frame.left).join("")}${gap}
                  <td width="100%">
              <table ${TABLE} width="100%">
                <tr><td height="${shade / 4}" style="height: ${shade / 4}px; ${EMPTY}"></td></tr>${rows}
              </table>
                  </td>
                  ${gap}${down(frame.right).reverse().join("")}
                </tr>
                <tr>
                  ${cornerCell("bl")}
                  <td valign="bottom" style="${EMPTY}">${across([...frame.bottom].reverse())}</td>
                  ${cornerCell("br")}
                </tr>
              </table>
              </div></div></div></div>
            </td>
          </tr>
        </table>`;
};

/** La tarjeta de noticia de la web: borde fino, fondo liso y la imagen hasta el borde. */
export const card = (rows: string, cover: string | null): string => {
  const radius = parseInt(GAME.thinRadius);
  const image = cover && `
                <tr>
                  <td style="padding: 0 0 24px; ${EMPTY}"><img src="${cover}" alt="" width="598" style="display: block; width: 100%; height: auto; border: 0; border-radius: ${radius - 1}px ${radius - 1}px 0 0;" /></td>
                </tr>`;
  return `
              <table ${TABLE} width="600" bgcolor="${COLOR.panel}" style="width: 100%; max-width: 600px; background-color: ${COLOR.panel}; border: 1px solid ${GAME.thinLine}; border-radius: ${radius}px; border-collapse: separate;">${image || `
                <tr><td height="24" style="height: 24px; ${EMPTY}"></td></tr>`}${rows}
              </table>`;
};

const font = (family: string, file: string, weight: number) =>
  `@font-face { font-family: '${family}'; src: url('${SITE_URL}/game-ui/${file}.woff2') format('woff2'); font-weight: ${weight}; }`;

/** La página del email: el logo y, abajo, una ventana (gameWindow) o una tarjeta (card). */
export const layout = ({ lang, subject, body, footer = "" }: { lang: string; subject: string; body: string; footer?: string }): string => `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <meta name="supported-color-schemes" content="dark" />
  <title>${subject}</title>
  <!--[if !mso]><!-->
  <style>
    ${font("Alegreya SC", "AlegreyaSC-Bold", 700)}
    ${font("Fira Sans", "FiraSans-Regular", 400)}
  </style>
  <!--<![endif]-->
</head>
<body style="margin: 0; padding: 0; background-color: ${GAME.page};">
  <table ${TABLE} width="100%" bgcolor="${GAME.page}" style="background-color: ${GAME.page};">
    <tr>
      <td align="center" style="padding: 32px 12px;">
        <a href="${SITE_URL}" target="_blank" style="text-decoration: none;"><img src="${SITE_URL}/logo.png" alt="Vetus Rex" width="200" style="display: block; width: 200px; height: auto; margin: 0 auto 24px; border: 0; ${TITLE} font-size: 28px; color: ${COLOR.gold};" /></a>${body}
        <p style="margin: 24px 0 0; font-family: ${FONT}; font-size: 13px; line-height: 1.8; color: ${COLOR.muted};">${footer}&copy; TikiTiki Studios</p>
      </td>
    </tr>
  </table>
</body>
</html>
`;
