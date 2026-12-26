const BATCH_SIZE = 50;

// Dominios que no reciben correo (RFC 2606): las cuentas de prueba.
const RESERVED = /[@.](example\.(com|net|org)|example|test|invalid|localhost)$/i;

export const canReceive = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !RESERVED.test(email);

/**
 * Manda a todos, en tandas. Resend rechaza la tanda entera si una sola dirección está mal: en ese caso se parte
 * al medio hasta dejarla sola, y el resto sale igual. Devuelve cuántos salieron y cuántos no.
 */
export async function sendAll(emails: string[], post: (batch: string[]) => Promise<Response>): Promise<{ sent: number; skipped: number }> {
  const valid = emails.filter(canReceive);
  const result = { sent: 0, skipped: emails.length - valid.length };

  const send = async (batch: string[]): Promise<void> => {
    const response = await post(batch);
    if (response.ok) {
      result.sent += batch.length;
      return;
    }
    const error = await response.text();
    if (response.status !== 422 || !error.includes("`to`")) throw new Error(`Resend API error ${response.status}: ${error}`);
    if (batch.length === 1) {
      result.skipped++;
      return;
    }
    const half = Math.ceil(batch.length / 2);
    await send(batch.slice(0, half));
    await send(batch.slice(half));
  };

  for (let i = 0; i < valid.length; i += BATCH_SIZE) await send(valid.slice(i, i + BATCH_SIZE));
  return result;
}
