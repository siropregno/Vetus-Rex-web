# Emails de Supabase Auth

Se pegan a mano en Supabase → Authentication → Email Templates. Este repo es la copia de referencia.

## reset-password.html → Reset password

No se edita a mano: sale de `build.mjs`, con el mismo aspecto que los otros emails
(`supabase/functions/_shared/email.ts`). Después de cambiar algo, `node supabase/templates/build.mjs` y pegarlo de nuevo.

Asunto (sale en el idioma de la página desde donde se pidió):

```
{{ if eq .RedirectTo (printf "%s/es/reset-password" .SiteURL) }}Recuperar contraseña{{ else if eq .RedirectTo (printf "%s/de/reset-password" .SiteURL) }}Passwort zurücksetzen{{ else }}Reset your password{{ end }}
```

- El enlace lleva `{{ .TokenHash }}` a `/reset-password`, que lo usa recién al guardar. No cambiarlo por
  `{{ .ConfirmationURL }}`: ese se gasta al abrirlo, y algunos correos abren los enlaces para revisarlos.
- Necesita el SMTP propio (Resend) y la Site URL en `https://vetusrex.online`, sin barra al final.
- `npm run eval:reset` revisa que Supabase acepte la dirección de vuelta. No manda emails.
