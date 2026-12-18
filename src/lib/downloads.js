/**
 * Instaladores del juego, uno por sistema. Los publica vetus-rex-builds: "staging-latest" es una
 * etiqueta fija cuyos archivos se reemplazan en cada versión, así que estos enlaces no cambian.
 */
const BUILDS_URL = 'https://github.com/siropregno/vetus-rex-builds/releases/download/staging-latest'

export const DOWNLOADS = [
  { os: 'windows', name: 'Windows', url: `${BUILDS_URL}/VetusRexInstaller-win.exe` },
  { os: 'linux', name: 'Linux', url: `${BUILDS_URL}/VetusRexInstaller-linux.deb` },
]
