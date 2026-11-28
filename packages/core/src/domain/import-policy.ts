/** Con un nombre ya existente se conserva lo guardado salvo que se pida sobrescribir con algo. */
export function keepsExisting(overwrite: boolean, incomingValue: string): boolean {
  // Un archivo sin valor nunca borra el que ya hay.
  return !overwrite || incomingValue.length === 0;
}
