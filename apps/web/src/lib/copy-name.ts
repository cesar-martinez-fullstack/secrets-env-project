import { MAX_ENVIRONMENT_NAME_LENGTH } from '@secretvault/shared';

/** Nombre libre para una copia: el mismo si se puede; si no, «Nombre (copia)», «(copia 2)»… */
export function copyName(name: string, taken: readonly string[], label: string): string {
  const used = new Set(taken.map((item) => item.toLowerCase()));
  let candidate = name;
  for (let attempt = 1; used.has(candidate.toLowerCase()); attempt++) {
    const suffix = attempt === 1 ? ` (${label})` : ` (${label} ${attempt})`;
    candidate = name.slice(0, MAX_ENVIRONMENT_NAME_LENGTH - suffix.length).trimEnd() + suffix;
  }
  return candidate;
}
