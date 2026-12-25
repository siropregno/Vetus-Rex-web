// Revisa que "Exportar Datos" siga completo: cada tabla con datos de los jugadores tiene que estar en
// export_my_data (migración 0023 del juego) o acá abajo, con el motivo. Con --live mira además si ya está
// puesta en Supabase (pregunta sin sesión: no lee datos de nadie).
//   npm run eval:export [-- --live] [ruta/a/supabase/migrations]
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const args = process.argv.slice(2)
const dir = args.find((arg) => !arg.startsWith('--')) ?? fileURLToPath(new URL('../../vetus-rex/supabase/migrations', import.meta.url))

// Lo que no va en el archivo, y por qué.
const LEFT_OUT = {
  character_snapshots: 'versiones viejas de los personajes que ya van',
  server_join_tickets: 'duran minutos y son una llave para entrar',
  banned_emails: 'solo de cuentas que ya no existen',
  app_config: 'no es de los jugadores', save_check_settings: 'no es de los jugadores', game_servers: 'no es de los jugadores',
  news: 'la escribe el equipo',
}

const problems = []
try {
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
  const sql = Object.fromEntries(files.map((f) => [f, readFileSync(`${dir}/${f}`, 'utf8')]))
  const last = files.filter((f) => sql[f].includes('FUNCTION public.export_my_data()')).at(-1)
  if (!last) throw new Error('ninguna crea export_my_data()')
  const body = sql[last].split('AS $$')[1].split('$$;')[0]
  const exported = new Set([...body.matchAll(/(?:FROM|JOIN) (?:public\.)?(\w+)(?!\.)\b/g)].map((m) => m[1]))
  const game = Object.values(sql).flatMap((text) => [...text.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?(?:public\.)?(\w+)/gi)].map((m) => m[1].toLowerCase()))
  const web = [...readFileSync(new URL('../src/lib/database.js', import.meta.url), 'utf8').matchAll(/\.from\('(\w+)'\)/g)].map((m) => m[1])
  const tables = [...new Set([...game, ...web, 'profiles'])]
  const missing = tables.filter((name) => !exported.has(name) && !LEFT_OUT[name])
  if (missing.length) problems.push(`tablas que no están en el archivo ni explicadas: ${missing.join(', ')}`)
  else console.log(`ok     ${tables.length} tablas: ${tables.filter((name) => exported.has(name)).length} van en el archivo (${last}), ${tables.filter((name) => LEFT_OUT[name]).length} no, con su motivo`)
} catch (error) {
  problems.push(`migraciones: ${error.message}`)
}

if (args.includes('--live')) {
  const local = fileURLToPath(new URL('../.env.local', import.meta.url))
  const env = { ...Object.fromEntries((existsSync(local) ? readFileSync(local, 'utf8') : '').split(/\r?\n/).map((l) => l.match(/^(\w+)=["']?(.*?)["']?$/)?.slice(1)).filter(Boolean)), ...process.env }
  try {
    const res = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/rpc/export_my_data`, { method: 'POST', body: '{}', signal: AbortSignal.timeout(15_000), headers: { apikey: env.VITE_SUPABASE_ANON_KEY, 'content-type': 'application/json' } })
    const { code } = await res.json()
    if (code === '42501') console.log('ok     está en Supabase, y sin sesión no se puede usar')
    else problems.push(code === 'PGRST202' ? 'falta correr la migración en Supabase: el botón da error' : `respuesta inesperada de Supabase: ${res.status} ${code ?? ''}`)
  } catch (error) {
    problems.push(`no se pudo preguntar a Supabase: ${error.message}`)
  }
}
for (const problem of problems) console.error(`FALLA  ${problem}`)
if (problems.length) process.exitCode = 1
