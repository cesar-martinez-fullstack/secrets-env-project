import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (value: string): Buffer => createHash('sha256').update(value).digest();

/**
 * Compara la prueba de sesión recibida con la de la sesión en tiempo constante. Se comparan los
 * hash SHA-256 para que la longitud del valor no cambie el tiempo.
 */
export function hasValidProof(expected: string, provided: string | undefined): boolean {
  if (expected === '' || provided === undefined) return false;
  return timingSafeEqual(digest(expected), digest(provided));
}
