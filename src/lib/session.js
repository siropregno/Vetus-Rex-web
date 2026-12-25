/**
 * Si la sesión se abrió escribiendo la contraseña. El token de Supabase dice cómo se entró (amr); con el
 * enlace de recuperación no figura 'password'. Si no se puede leer, cuenta como que sí: pide la actual.
 */
export const signedInWithPassword = (session) => {
  try {
    const payload = session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { amr } = JSON.parse(atob(payload))
    return !amr?.length || amr.some(({ method }) => method === 'password')
  } catch {
    return true
  }
}
