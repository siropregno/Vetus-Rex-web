// Notas del parche (/patch-notes): lo que trae cada build publicada del juego.
//
// Las escribe el repo del juego (siropregno/Vetus-Rex, patch_notes/ y tools/release/patch_notes.py)
// y las sube al publicar una build a patch-notes-<canal>.json, en el repo público de builds. La web
// lo lee directo: una build nueva aparece acá sola, sin tocar ni volver a publicar la web (GitHub
// guarda el archivo hasta 5 minutos). El launcher muestra solo la última, en español e inglés.
// El formato está en docs/patch-notes.md del juego.

import { NEWS_LANGS } from '../utils/helpers'

// El canal que instala el launcher publicado. VITE_PATCH_NOTES_URL: otra dirección, para probar.
export const PATCH_NOTES_URL = import.meta.env.VITE_PATCH_NOTES_URL
  || 'https://raw.githubusercontent.com/siropregno/vetus-rex-builds/main/patch-notes-staging.json'

// En el orden en que se muestran.
export const PATCH_SECTIONS = ['added', 'modified', 'removed']

const text = (v) => (typeof v === 'string' ? v.trim() : '')
const list = (v) => (Array.isArray(v) ? v : [])

/** El texto de una línea en `lang`; si falta, en inglés; si no, el primero que haya. */
export const pickText = (line, lang) => {
  for (const code of [lang, 'en', ...NEWS_LANGS]) {
    const value = text(line?.[code])
    if (value) return value
  }
  return ''
}

/**
 * Las builds con notas, la más nueva primero, de lo que hay publicado. Lo que no sirve se saltea:
 * una línea rota no esconde a las demás. Tira un error si el archivo entero no es el historial.
 */
export const parsePatchNotes = (data) => {
  if (!data || typeof data !== 'object' || !Array.isArray(data.releases)) {
    throw new Error('Patch notes: unexpected format')
  }
  return data.releases
    .filter((r) => r && typeof r === 'object')
    .map((r) => ({
      version: text(r.version),
      build: Number.isInteger(r.build) ? r.build : 0,
      date: text(r.date),
      ...Object.fromEntries(PATCH_SECTIONS.map((s) => [s, list(r[s]).filter((line) => pickText(line, 'en'))])),
    }))
    .filter((r) => PATCH_SECTIONS.some((s) => r[s].length > 0))
    .sort((a, b) => b.build - a.build)
}

/** { data, error }, como las funciones de database.js. Sin archivo todavía (404) no hay notas. */
export const fetchPatchNotes = async (url = PATCH_NOTES_URL) => {
  try {
    const response = await fetch(url)
    if (response.status === 404) return { data: [], error: null }
    if (!response.ok) throw new Error(`Patch notes: HTTP ${response.status}`)
    return { data: parsePatchNotes(await response.json()), error: null }
  } catch (error) {
    return { data: null, error }
  }
}
