// Revisa que los términos y condiciones sigan diciendo la verdad sobre lo que guarda la base: compara con las
// migraciones del repo del juego (al lado de este, o la carpeta que se le pase).
//   npm run eval:agreement [-- ruta/a/supabase/migrations]
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { MESSAGE_DAYS } from '../src/lib/agreement.js'

const dir = process.argv[2] ?? fileURLToPath(new URL('../../vetus-rex/supabase/migrations', import.meta.url))

// Cada tabla y la cláusula del acuerdo que la cubre (null: no guarda nada de los jugadores). Una tabla
// nueva hay que sumarla acá y, si el acuerdo no la nombra, también al texto (con AGREEMENT_VERSION nueva).
const COVERED = {
  characters: '3.2', character_save_log: '3.2', character_snapshots: '3.2', character_gold_log: '3.2', duel_results: '3.2',
  direct_messages: '3.3', friendships: '3.4', friend_blocks: '3.4', friend_settings: '3.4', session_invites: '3.4',
  banned_emails: '10.3', presence: '3.5', server_join_tickets: '3.5', server_sessions: '3.5',
  app_config: null, save_check_settings: null, game_servers: null,
}

const problems = []
let sql = ''
try {
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) sql += readFileSync(`${dir}/${file}`, 'utf8')
} catch (error) {
  problems.push(`no se pueden leer las migraciones: ${error.message}`)
}
if (sql) {
  const tables = new Set([...sql.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?(?:public\.)?(\w+)/gi)].map((m) => m[1].toLowerCase()))
  const unknown = [...tables].filter((name) => COVERED[name] === undefined)
  if (unknown.length) problems.push(`tablas que el acuerdo no contempla: ${unknown.join(', ')}`)
  const { sections } = JSON.parse(readFileSync(new URL('../src/i18n/es.json', import.meta.url), 'utf8')).agreement
  const missing = [...new Set(Object.values(COVERED))].filter((n) => n && !sections[n.split('.')[0] - 1]?.clauses[n.split('.')[1] - 1])
  if (missing.length) problems.push(`cláusulas que ya no existen: ${missing.join(', ')}`)
  const days = [...sql.matchAll(/DELETE FROM public\.direct_messages[^;]*?interval '(\d+) days'/gi)].map((m) => Number(m[1]))
  if (!days.length || days.some((d) => d !== MESSAGE_DAYS)) problems.push(`los mensajes privados se borran a los ${days.join(', ') || '?'} días y el acuerdo dice ${MESSAGE_DAYS}`)
  if (!problems.length) console.log(`ok     ${tables.size} tablas contempladas; mensajes privados: ${MESSAGE_DAYS} días`)
}
for (const problem of problems) console.error(`FALLA  ${problem}`)
if (problems.length) process.exitCode = 1
