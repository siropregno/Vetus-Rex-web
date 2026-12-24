// Revisa contra GitHub que los enlaces de la página Descargas bajen de verdad un instalador:
// que existan, que no estén vacíos y que el archivo sea del tipo que dice ser. Y que los requisitos que
// muestra la página sigan siendo los de la build publicada.
// Usa la red, por eso va aparte de los tests:  npm run eval:downloads
import { DOWNLOADS, FREE_SPACE_GB, LINUX_MIN } from '../src/lib/downloads.js'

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

const BASE = DOWNLOADS[0].url.replace(/[^/]+$/, '')
const get = async (url, options) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000), ...options })
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`)
  return res
}

// El .exe es de 64 bits y no está firmado: la página avisa del cartel de Windows. Si un día se firma, el
// aviso sobra. Se lee del encabezado del archivo (tipo de máquina y tamaño de la firma).
const checkWindowsNote = async () => {
  const { url } = DOWNLOADS.find(({ os }) => os === 'windows')
  const head = Buffer.from(await (await get(url, { headers: { Range: 'bytes=0-4095' } })).arrayBuffer())
  const pe = head.readUInt32LE(0x3c)
  if (head.readUInt16LE(pe + 4) !== 0x8664) return 'el instalador ya no es de 64 bits (x86_64)'
  if (head.readUInt32LE(pe + 24 + 112 + 4 * 8 + 4) > 0) return 'el instalador ya está firmado: sacar downloads.note.windows'
  console.log('ok     windows: 64 bits y sin firma, como avisa la página')
  return null
}

// Las distribuciones mínimas las escribe la CI del juego en el texto del release.
const checkDistros = async () => {
  const [, owner, repo, tag] = BASE.match(/github\.com\/([^/]+)\/([^/]+)\/releases\/download\/([^/]+)/)
  const { body } = await (await get(`https://api.github.com/repos/${owner}/${repo}/releases/tags/${tag}`)).json()
  const wrong = Object.entries(LINUX_MIN).filter(([name, version]) => !body.includes(`${name.replace('Linux ', '')} ${version}`))
  if (wrong.length) return `el release ya no dice ${wrong.map((x) => x.join(' ')).join(', ')}: "${body}"`
  console.log(`ok     linux: ${Object.entries(LINUX_MIN).map((x) => x.join(' ')).join(', ')} o más nuevos`)
  return null
}

// El juego, el launcher (el bajado y el instalado) y lugar para bajar de nuevo el archivo más grande al actualizar.
const checkSpace = async () => {
  for (const name of ['manifest.json', 'manifest-linux.json']) {
    const { files, launcher } = await (await get(BASE + name)).json()
    const sizes = files.map(({ size }) => size)
    const gb = (sizes.reduce((a, b) => a + b, 0) + 2 * launcher.size + Math.max(...sizes)) / 1e9
    if (!(gb <= FREE_SPACE_GB)) return `${name} necesita ${gb.toFixed(2)} GB y la página dice ${FREE_SPACE_GB}`
    console.log(`ok     ${name}: usa hasta ${gb.toFixed(2)} GB de ${FREE_SPACE_GB}`)
  }
  return null
}

const checks = [
  ...DOWNLOADS.map((item) => [`${item.os} (${item.url})`, () => check(item)]),
  ['aviso de Windows', checkWindowsNote],
  ['distribuciones', checkDistros],
  ['espacio', checkSpace],
]
await Promise.all(checks.map(async ([name, run]) => {
  const problem = await run().catch((error) => error.message)
  if (!problem) return
  console.error(`FALLA  ${name}: ${problem}`)
  process.exitCode = 1
}))
