/** Por qué no se pudo guardar la contraseña, o mandar el enlace para recuperarla. */
export const passwordErrorText = (t, { message, code, status }) => {
  if (message === 'Invalid credentials') return t('changePassword.wrongCurrent')
  if (message === 'Invalid link') return t('reset.expired')
  if (code === 'same_password') return t('changePassword.same')
  if (code === 'weak_password') return t('changePassword.weak')
  if (status === 429) return t('changePassword.wait')
  return t(!status || status >= 500 ? 'login.noConnection' : 'login.unexpectedError')
}
