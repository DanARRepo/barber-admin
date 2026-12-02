import crypto from "crypto";

const KEY_LENGTH = 64;

/**
 * Deriva un hash de una credencial (contraseña o PIN) usando scrypt con sal aleatoria.
 * Formato almacenado: "<sal_hex>:<hash_hex>".
 */
export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(secret, salt, KEY_LENGTH).toString("hex");
  return `${salt}:${derived}`;
}

/** Verifica una credencial contra un hash previamente generado con `hashSecret`. */
export function verifySecret(secret: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;

  const expected = Buffer.from(hash, "hex");
  const derived = crypto.scryptSync(secret, salt, KEY_LENGTH);
  return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
}
