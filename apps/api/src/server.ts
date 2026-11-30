import { createApp } from './app';
import { insecureExposureWarning, type ApiConfig } from './config';
import {
  createContainer,
  disposeContainer,
  type Container,
  type ContainerOverrides,
} from './container';
import { PresenceMonitor, PRESENCE_CHECK_MS } from './desktop/presence';

const SESSION_SWEEP_MS = 30_000;

type StopReason = 'signal' | 'idle' | 'button';

function listen(container: Container, presence: PresenceMonitor) {
  const stop = (reason: StopReason): void => {
    container.logger.info('server.stopping', { reason });
    void container.sessionStore.clear();
    disposeContainer(container);
    void server.stop(true);
    process.exit(0);
  };
  const app = createApp(container, {
    beat: () => presence.beat(),
    shutdown: () => stop('button'),
  });
  const server = Bun.serve({
    port: container.config.port,
    hostname: container.config.host,
    fetch: app.fetch,
    idleTimeout: 60,
    maxRequestBodySize: container.config.maxBodyBytes,
  });
  return stop;
}

function schedule(container: Container, presence: PresenceMonitor, stop: (r: StopReason) => void) {
  // Auto-lock: purga las sesiones inactivas y destruye sus claves en RAM.
  setInterval(() => void container.sessionStore.purgeExpired(), SESSION_SWEEP_MS).unref();
  process.on('SIGINT', () => stop('signal'));
  process.on('SIGTERM', () => stop('signal'));
  if (!container.config.desktop) return;
  setInterval(() => {
    if (presence.shouldStop()) stop('idle');
  }, PRESENCE_CHECK_MS);
}

export async function startServer(
  config: ApiConfig,
  overrides: ContainerOverrides = {},
): Promise<Container> {
  const container = createContainer(config, overrides);
  try {
    const warning = insecureExposureWarning(config);
    await container.logLevelService.load();
    if (warning) container.logger.warn('server.insecure_exposure', { detail: warning });
    const presence = new PresenceMonitor();
    schedule(container, presence, listen(container, presence));
  } catch (error) {
    disposeContainer(container);
    throw error;
  }
  return container;
}
