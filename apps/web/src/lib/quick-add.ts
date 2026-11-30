import { validateSecretName } from '@secretvault/shared';

/** Qué debe pasar al confirmar el alta rápida: crear, o llevar el cursor al campo que falta. */
export type QuickAddStep = 'name' | 'invalid-name' | 'value' | 'create';

export function quickAddStep(name: string, value: string): QuickAddStep {
  if (name.trim() === '') return 'name';
  if (validateSecretName(name).length > 0) return 'invalid-name';
  return value === '' ? 'value' : 'create';
}
