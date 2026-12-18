// Revisa que el enlace del pie lleve de verdad a la web del estudio: que responda y que sea la suya.
// Usa la red, por eso va aparte de los tests:  npm run eval:studio
import { STUDIO_URL } from '../src/lib/studio.js'

const check = async () => {
  const res = await fetch(STUDIO_URL, { signal: AbortSignal.timeout(30_000) })
  if (!res.ok) return `HTTP ${res.status}`
  const title = (await res.text()).match(/<title>([^<]*)/)?.[1] ?? ''
  if (!/tiki-?tiki studios/i.test(title)) return `no es la web del estudio (título: "${title}")`
  console.log(`ok     ${STUDIO_URL} -> ${res.url} ("${title}")`)
  return null
}

const problem = await check().catch((error) => error.message)
if (problem) {
  console.error(`FALLA  ${STUDIO_URL}: ${problem}`)
  process.exitCode = 1
}
