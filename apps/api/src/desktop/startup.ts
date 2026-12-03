import { describeError } from '../logging/request-log';
import type { Logger } from '../logging/logger';

const HEALTH_TIMEOUT_MS = 2000;

export interface StartupDeps {
  fetch: (url: string, init: { signal: AbortSignal }) => Promise<Response>;
  openBrowser: (url: string) => Promise<void>;
  showStartupError: (message: string) => Promise<void>;
  logger: Pick<Logger, 'error'>;
  logFile: string;
}

export function appUrl(port: number): string {
  // 127.0.0.1 y no localhost: otro proceso podría escuchar en [::1] con el mismo puerto (ADR-0017).
  return `http://127.0.0.1:${port}`;
}

function isAddressInUse(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'EADDRINUSE';
}

async function isSecretVaultRunning(port: number, deps: StartupDeps): Promise<boolean> {
  try {
    const response = await deps.fetch(`http://127.0.0.1:${port}/api/health`, {
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    const body = (await response.json()) as { app?: unknown } | null;
    return body?.app === 'SecretVault';
  } catch {
    return false;
  }
}

/**
 * Arranca en modo escritorio. Devuelve `null` si este proceso queda atendiendo, o su código de
 * salida si no. Comprueba antes si ya hay una instancia: arrancar abre y migra la base, y la
 * otra puede ser de una versión anterior que la tiene abierta.
 */
export async function launchDesktop(
  port: number,
  start: () => Promise<unknown>,
  deps: StartupDeps,
): Promise<0 | 1 | null> {
  if (await isSecretVaultRunning(port, deps)) {
    await deps.openBrowser(appUrl(port));
    return 0;
  }
  try {
    await start();
  } catch (error) {
    return handleStartupFailure(error, port, deps);
  }
  await deps.openBrowser(appUrl(port));
  return null;
}

/** Atiende un arranque fallido en modo escritorio y devuelve el código de salida del proceso. */
export async function handleStartupFailure(
  error: unknown,
  port: number,
  deps: StartupDeps,
): Promise<0 | 1> {
  const portTaken = isAddressInUse(error);
  if (portTaken && (await isSecretVaultRunning(port, deps))) {
    await deps.openBrowser(appUrl(port));
    return 0;
  }
  const failure = error instanceof Error ? error : new Error('Unknown startup failure');
  deps.logger.error('server.start_failed', { port, ...describeError(failure) });
  await deps.showStartupError(
    portTaken
      ? `El puerto ${port} lo usa otro programa. Cambia PORT en el archivo .env junto a SecretVault.`
      : `SecretVault no pudo arrancar. El detalle está en:\n${deps.logFile}`,
  );
  return 1;
}
