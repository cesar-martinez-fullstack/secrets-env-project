import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ApiConfig } from '../config';
import { createLogger } from '../logging/logger';
import { startServer } from '../server';
import { showStartupError } from './alert';
import { openBrowser } from './browser';
import { openLogFile } from './log-file';
import { launchDesktop } from './startup';

function assertWebApp(publicDir: string): void {
  if (!existsSync(join(publicDir, 'index.html'))) {
    throw new Error('Web app not found next to the executable');
  }
}

/** Arranque sin consola: registra en un archivo, avisa en una ventana y abre el navegador. */
export async function runDesktop(config: ApiConfig): Promise<void> {
  // En el ejecutable, la carpeta de trabajo ya es la suya.
  const logFile = openLogFile(process.cwd());
  const write = (line: string) => logFile.write(line);
  const start = async () => {
    assertWebApp(config.publicDir);
    await startServer(config, { logWriter: write });
  };
  const code = await launchDesktop(config.port, start, {
    fetch,
    openBrowser,
    showStartupError,
    logger: createLogger({ level: config.logLevel, write }),
    logFile: logFile.path,
  });
  if (code !== null) process.exit(code);
}
