import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const MAX_LOG_BYTES = 5 * 1024 * 1024;

export interface LogFile {
  readonly path: string;
  write(line: string): void;
}

// Sin consola no hay dónde avisar y un fallo del registro no puede tumbar la aplicación.
function bestEffort(action: () => void): void {
  try {
    action();
  } catch {
    return;
  }
}

export function openLogFile(baseDir: string): LogFile {
  const path = join(baseDir, 'logs', 'secretvault.log');
  bestEffort(() => mkdirSync(dirname(path), { recursive: true }));
  bestEffort(() => {
    if (statSync(path).size > MAX_LOG_BYTES) renameSync(path, `${path}.1`);
  });
  return { path, write: (line) => bestEffort(() => appendFileSync(path, `${line}\n`)) };
}
