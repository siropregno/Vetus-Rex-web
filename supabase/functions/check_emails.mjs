// Revisa que lo que los emails cargan de internet exista: las imágenes. No manda nada.
//   node supabase/functions/check_emails.mjs
import { buildEmailHtml as news } from './send-news-notification/email.ts'
import { buildEmailHtml as ticket } from './send-ticket-notification/email.ts'
import { resetPassword } from '../templates/build.mjs'

const html = news({ id: '1', title: 't', tag: 'update', content: '', cover_image_url: null }, 'es')
  + ticket({ id: '1', subject: 't', tag: 'bug', priority: 'low', username: 'u', content: '' }) + resetPassword()
for (const url of new Set([...html.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1]))) {
  const response = await fetch(url)
  const type = response.headers.get('content-type')
  const kb = Math.round((await response.arrayBuffer()).byteLength / 1024)
  const ok = response.ok && type?.startsWith('image/') && kb < 1024
  console.log(`${ok ? 'ok    ' : 'FALLA '} ${url} (HTTP ${response.status}, ${type}, ${kb} KB)`)
  if (!ok) process.exitCode = 1
}
