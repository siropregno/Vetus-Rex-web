// Revisa contra GitHub que los enlaces de la página Descargas bajen de verdad un instalador:
// que existan, que no estén vacíos y que el archivo sea del tipo que dice ser.
// Usa la red, por eso va aparte de los tests:  npm run eval:downloads
import { DOWNLOADS } from '../src/lib/downloads.js'

const MIN_BYTES = 5 * 1024 * 1024
// Primeros bytes de cada formato: ejecutable de Windows y archivo "ar" (.deb).
const SIGNATURES = { windows: 'MZ', linux: '!<arch>\n' }

const check = async ({ os, url }) => {
  const signature = SIGNATURES[os]
  if (!signature) return `no sé qué tipo de archivo esperar para "${os}"`
  const res = await fetch(url, { headers: { Range: `bytes=0-${signature.length - 1}` }, signal: AbortSignal.timeout(30_000) })
  if (res.status !== 206) {
    await res.body?.cancel()
    return `HTTP ${res.status}`
  }
  const size = Number(res.headers.get('content-range')?.split('/')[1])
  if (!(size >= MIN_BYTES)) return `pesa ${size} bytes`
  const start = Buffer.from(await res.arrayBuffer()).toString('latin1')
  if (start !== signature) return `no es el tipo esperado (empieza con ${JSON.stringify(start)})`
  console.log(`ok     ${os}: ${(size / 1024 / 1024).toFixed(1)} MB`)
  return null
}

for (const item of DOWNLOADS) {
  const problem = await check(item).catch((error) => error.message)
  if (problem) {
    console.error(`FALLA  ${item.os}: ${problem}\n       ${item.url}`)
    process.exitCode = 1
  }
}
