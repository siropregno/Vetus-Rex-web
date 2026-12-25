/**
 * Términos y condiciones (/terms). Los textos están en src/i18n (agreement) y la página en src/pages/Agreement.
 * Si cambia algo de fondo (qué se guarda, qué se puede hacer con una cuenta), poner la fecha nueva:
 * a todos se les vuelve a pedir que lo acepten.
 */
export const AGREEMENT_VERSION = '2026-12-24'

/** A los cuántos días se borran los mensajes privados (messages_cleanup, migración 0008 del juego). */
export const MESSAGE_DAYS = 90

/** Lo que queda guardado en la cuenta al aceptar (user_metadata de Supabase Auth). */
export const acceptance = (now = new Date()) => ({
  agreement_version: AGREEMENT_VERSION,
  agreement_accepted_at: now.toISOString(),
})

export const hasAccepted = (user) => user?.user_metadata?.agreement_version === AGREEMENT_VERSION
