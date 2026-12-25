// Revisa que el enlace para recuperar la contraseña pueda volver a la web. Le pide a Supabase que verifique
// un código falso y mira a dónde redirige: si la dirección no está permitida, manda a la Site URL. No envía
// emails ni toca ninguna cuenta.
//   npm run eval:reset
import { readFileSync } from 'node:fs'

const env = process.env.VITE_SUPABASE_URL ? process.env
  : Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/).filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]))

const pages = ['es', 'en', 'de'].map((lang) => `https://vetusrex.online/${lang}/reset-password`).concat('http://localhost:5173/es/reset-password')
const results = await Promise.all(pages.map(async (page) => {
  const query = new URLSearchParams({ token: 'not-a-token', type: 'recovery', apikey: env.VITE_SUPABASE_ANON_KEY, redirect_to: page })
  const response = await fetch(`${env.VITE_SUPABASE_URL}/auth/v1/verify?${query}`, { redirect: 'manual' })
  return { page, target: (response.headers.get('location') ?? `HTTP ${response.status}`).split('#')[0] }
}))
for (const { page, target } of results) console.log(target === page ? `ok     ${page}` : `FALLA  ${page} -> ${target}`)
if (results.some(({ page, target }) => target !== page)) {
  console.error('Supabase -> Authentication -> URL Configuration: Site URL https://vetusrex.online, Redirect URLs http://localhost:5173/**')
  process.exitCode = 1
}
