import { win32 } from 'node:path';

/**
 * Ruta completa de un programa de Windows: por el nombre solo se buscaría antes en la carpeta de
 * trabajo, que es la del ejecutable.
 */
export function system32(...segments: string[]): string {
  return win32.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', ...segments);
}
