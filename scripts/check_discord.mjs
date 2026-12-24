// Revisa que la invitación de Discord siga sirviendo: que exista, que sea la del servidor de Vetus Rex
// y que no venza. Usa la red, por eso va aparte de los tests:  npm run eval:discord
import { DISCORD_URL } from '../src/lib/discord.js'

const check = async () => {
  const code = new URL(DISCORD_URL).pathname.slice(1)
  const res = await fetch(`https://discord.com/api/v10/invites/${code}?with_expiration=true`, { signal: AbortSignal.timeout(30_000) })
  if (!res.ok) return `HTTP ${res.status}${res.status === 404 ? ' (la invitación venció o la borraron)' : ''}`
  const { guild, expires_at } = await res.json()
  if (!/vetus rex/i.test(guild?.name ?? '')) return `lleva a otro servidor ("${guild?.name}")`
  if (expires_at) return `vence el ${expires_at}: hace falta una invitación sin vencimiento`
  console.log(`ok     ${DISCORD_URL} -> "${guild.name}", sin vencimiento`)
  return null
}

const problem = await check().catch((error) => error.message)
if (problem) {
  console.error(`FALLA  ${DISCORD_URL}: ${problem}`)
  process.exitCode = 1
}
