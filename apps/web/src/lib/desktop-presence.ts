import type { HealthDto } from '@secretvault/shared';

export const HEARTBEAT_MS = 30_000;

export interface DesktopPresenceDeps {
  getHealth: () => Promise<HealthDto>;
  sendPresence: () => Promise<unknown>;
  onEnabled: () => void;
  onLost: () => void;
}

export function isNetworkError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'NETWORK_ERROR';
}

/** Latido hacia la aplicación de escritorio. `tick` devuelve `false` cuando no hay que seguir. */
export function createDesktopPresence(deps: DesktopPresenceDeps) {
  let desktop: boolean | null = null;
  let connected = false;

  async function detect(): Promise<void> {
    desktop = (await deps.getHealth()).desktop;
    if (desktop) deps.onEnabled();
  }

  async function tick(): Promise<boolean> {
    try {
      if (desktop === null) await detect();
      if (!desktop) return false;
      await deps.sendPresence();
      connected = true;
    } catch (error) {
      if (connected && isNetworkError(error)) {
        deps.onLost();
        return false;
      }
    }
    return true;
  }

  return { tick };
}
