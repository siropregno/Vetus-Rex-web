// Arma reset-password.html con el mismo aspecto que los otros emails. Supabase completa lo que va entre {{ }}.
//   node supabase/templates/build.mjs
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { button, COLOR, gameWindow, layout, row, title } from '../functions/_shared/email.ts'

const byLang = (es, de, en) => `{{ if eq $lang "es" }}${es}{{ else if eq $lang "de" }}${de}{{ else }}${en}{{ end }}`
const cameFrom = (lang) => `eq .RedirectTo (printf "%s/${lang}/reset-password" .SiteURL)`

// El idioma es el de la página desde donde se pidió. Si se pide desde el panel de Supabase no hay página:
// va a la que está en inglés.
const setup = `{{ $lang := "en" }}{{ if ${cameFrom('es')} }}{{ $lang = "es" }}{{ else if ${cameFrom('de')} }}{{ $lang = "de" }}{{ end }}`
  + '{{ $page := .RedirectTo }}{{ if eq .RedirectTo .SiteURL }}{{ $page = printf "%s/en/reset-password" .SiteURL }}{{ end }}'

export const resetPassword = () => setup + layout({
  lang: '{{ $lang }}',
  subject: 'Vetus Rex',
  body: gameWindow(
    row(title(byLang('Recuperar Contraseña', 'Passwort zurücksetzen', 'Reset Password')), 'padding-bottom: 12px; text-align: center;')
      + row(byLang('Elige una contraseña nueva para tu cuenta.', 'Wähle ein neues Passwort für dein Konto.', 'Choose a new password for your account.'), 'text-align: center;')
      + row(button('{{ $page }}?token_hash={{ .TokenHash }}', byLang('Cambiar contraseña', 'Passwort ändern', 'Change password')))
      + row(byLang('Si no lo pediste, ignora este email.', 'Falls du das nicht angefordert hast, ignoriere diese E-Mail.', "If you didn't ask for this, ignore this email."), `font-size: 13px; color: ${COLOR.muted}; text-align: center;`),
  ),
})

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL('./reset-password.html', import.meta.url), resetPassword())
}
