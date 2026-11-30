import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ApiConfig } from '../config';
import { createLogger } from '../logging/logger';
import { startServer } from '../server';
import { showStartupError } from './alert';
import { openBrowser } from './browser';
import { openLogFile } from './log-file';
import { appUrl, handleStartupFailure } from './startup';

function assertWebApp(publicDir: string): void {
  if (!existsSync(join(publicDir, 'index.html'))) {
    throw new Error('Web app not found next to the executable');
  }
}

/** Arranque sin consola: registra en un archivo, avisa en una ventana y abre el navegador. */
export async function runDesktop(config: ApiConfig): Promise<void> {
  const logFile = openLogFile(dirname(process.execPath));
  const write = (line: string) => logFile.write(line);
  try {
    assertWebApp(config.publicDir);
    await startServer(config, { logWriter: write });
  } catch (error) {
    const code = await handleStartupFailure(error, config.port, {
      fetch,
      openBrowser,
      showStartupError,
      logger: createLogger({ level: config.logLevel, write }),
      logFile: logFile.path,
    });
    process.exit(code);
  }
  await openBrowser(appUrl(config.port));
}
