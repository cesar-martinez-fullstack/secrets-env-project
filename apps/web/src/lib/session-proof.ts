/**
 * Segunda parte de la sesión (ADR-0017). Vive en `localStorage`, que es por origen (puerto incluido)
 * y común a las pestañas: así otro servidor local que reciba la cookie no la puede usar. Se lee en
 * cada petición, no se copia a una variable, para que desbloquear en una pestaña sirva en las demás.
 */
const KEY = 'sv:session-proof';

// El almacenamiento puede estar bloqueado por el navegador: sin él se queda sin sesión, no se rompe.
function attempt<T>(action: () => T, fallback: T): T {
  try {
    return action();
  } catch {
    return fallback;
  }
}

export function readSessionProof(): string | null {
  return attempt(() => localStorage.getItem(KEY), null);
}

export function saveSessionProof(proof: string): void {
  attempt(() => localStorage.setItem(KEY, proof), undefined);
}

export function clearSessionProof(): void {
  attempt(() => localStorage.removeItem(KEY), undefined);
}

/** Borra solo la prueba rechazada: otra pestaña puede haber guardado ya la de una sesión nueva. */
export function clearSessionProofIf(rejected: string | null): void {
  if (rejected !== null && readSessionProof() === rejected) clearSessionProof();
}
