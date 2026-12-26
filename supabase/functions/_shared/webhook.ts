/**
 * La clave con la que llama el webhook de la base, o null si no es una clave de servicio.
 *
 * No se compara con SUPABASE_SERVICE_ROLE_KEY: el webhook guarda la clave de cuando se creó, y Supabase le da
 * a las funciones otra más nueva; las dos valen. La firma la revisa Supabase antes de llegar acá (verify_jwt en
 * config.toml), y otra vez la base: las consultas se hacen con esta misma clave, así que una inventada no lee nada.
 */
export function serviceKey(req: Request): string | null {
  const key = req.headers.get("Authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!key) return null;
  if (key.startsWith("sb_secret_")) return key;
  try {
    const claims = JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return claims.role === "service_role" ? key : null;
  } catch {
    return null;
  }
}
