/**
 * Instaladores del juego, uno por sistema. Los publica vetus-rex-builds: "staging-latest" es una
 * etiqueta fija cuyos archivos se reemplazan en cada versión, así que estos enlaces no cambian.
 */
const BUILDS_URL = 'https://github.com/siropregno/vetus-rex-builds/releases/download/staging-latest'

export const DOWNLOADS = [
  { os: 'windows', name: 'Windows', url: `${BUILDS_URL}/VetusRexInstaller-win.exe` },
  { os: 'linux', name: 'Linux', url: `${BUILDS_URL}/VetusRexInstaller-linux.deb` },
]

/**
 * Lo que pide el juego (launcher/README.md y build_deb.sh del repo del juego). Va aparte de los textos
 * para que `npm run eval:downloads` lo compare con la build publicada.
 */
export const LINUX_MIN = { Ubuntu: '22.04', 'Linux Mint': '21', Debian: '12' }
export const FREE_SPACE_GB = 1
