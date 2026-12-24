// Revisa que el acuerdo de usuario siga diciendo la verdad sobre lo que guarda la base: compara con las
// migraciones del repo del juego (al lado de este, o la carpeta que se le pase).
//   npm run eval:agreement [-- ruta/a/supabase/migrations]
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { MESSAGE_DAYS } from '../src/lib/agreement.js'

const dir = process.argv[2] ?? fileURLToPath(new URL('../../vetus-rex/supabase/migrations', import.meta.url))

// Cada tabla y qué línea del acuerdo la cubre. Una tabla nueva hay que sumarla acá y, si guarda algo de
// los jugadores que el acuerdo no nombra, también al texto (con AGREEMENT_VERSION nueva).
const COVERED = {
  characters: 'personajes', character_save_log: 'personajes', character_snapshots: 'personajes', character_gold_log: 'personajes',
  duel_results: 'personajes', friendships: 'amigos', friend_blocks: 'bloqueos', friend_settings: 'si estás conectado',
  presence: 'si estás conectado e IP', session_invites: 'amigos', direct_messages: 'mensajes privados',
  server_join_tickets: 'personajes', server_sessions: 'personajes',
  app_config: 'nada de jugadores', save_check_settings: 'nada de jugadores', game_servers: 'nada de jugadores',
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
  const unknown = [...tables].filter((name) => !COVERED[name])
  if (unknown.length) problems.push(`tablas que el acuerdo no contempla: ${unknown.join(', ')}`)
  const days = [...sql.matchAll(/DELETE FROM public\.direct_messages[^;]*?interval '(\d+) days'/gi)].map((m) => Number(m[1]))
  if (!days.length || days.some((d) => d !== MESSAGE_DAYS)) problems.push(`los mensajes privados se borran a los ${days.join(', ') || '?'} días y el acuerdo dice ${MESSAGE_DAYS}`)
  if (!problems.length) console.log(`ok     ${tables.size} tablas contempladas; mensajes privados: ${MESSAGE_DAYS} días`)
}
for (const problem of problems) console.error(`FALLA  ${problem}`)
if (problems.length) process.exitCode = 1
