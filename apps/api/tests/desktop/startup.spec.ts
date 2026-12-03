import { describe, expect, it } from 'bun:test';
import { handleStartupFailure, launchDesktop, type StartupDeps } from '../../src/desktop/startup';
import type { LogFields } from '../../src/logging/logger';

const addressInUse = Object.assign(new Error('Failed to start server'), { code: 'EADDRINUSE' });

function setup(health: () => Promise<Response>) {
  const opened: string[] = [];
  const alerts: string[] = [];
  const logged: Array<[string, LogFields | undefined]> = [];
  const deps: StartupDeps = {
    fetch: (url) => {
      expect(url).toBe('http://127.0.0.1:3500/api/health');
      return health();
    },
    openBrowser: async (url) => void opened.push(url),
    showStartupError: async (message) => void alerts.push(message),
    logger: { error: (event, fields) => void logged.push([event, fields]) },
    logFile: 'C:\\sv\\logs\\secretvault.log',
  };
  return { deps, opened, alerts, logged };
}

const answer = (body: unknown) => async () => Response.json(body);

describe('handleStartupFailure', () => {
  it('should open the running instance and exit cleanly when SecretVault owns the port', async () => {
    const { deps, opened, alerts } = setup(answer({ status: 'ok', app: 'SecretVault' }));

    expect(await handleStartupFailure(addressInUse, 3500, deps)).toBe(0);
    expect(opened).toEqual(['http://127.0.0.1:3500']);
    expect(alerts).toEqual([]);
  });

  it.each([
    ['another app', answer({ status: 'ok', app: 'Other' })],
    ['a non JSON answer', async () => new Response('<html>')],
    ['no answer', async () => Promise.reject(new Error('timeout'))],
  ])('should explain that the port is taken when it gets %s', async (_case, health) => {
    const { deps, opened, alerts } = setup(health);

    expect(await handleStartupFailure(addressInUse, 3500, deps)).toBe(1);
    expect(opened).toEqual([]);
    expect(alerts).toEqual([
      'El puerto 3500 lo usa otro programa. Cambia PORT en el archivo .env junto a SecretVault.',
    ]);
  });

  it('should point to the log file on any other failure without echoing its message', async () => {
    const { deps, alerts, logged } = setup(answer({}));

    const code = await handleStartupFailure(new TypeError('private detail'), 3500, deps);

    expect(code).toBe(1);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toContain('C:\\sv\\logs\\secretvault.log');
    expect(JSON.stringify([alerts, logged])).not.toContain('private detail');
    expect(logged[0]?.[0]).toBe('server.start_failed');
    expect(logged[0]?.[1]?.errorName).toBe('TypeError');
  });
});

describe('launchDesktop', () => {
  const running = answer({ status: 'ok', app: 'SecretVault' });
  const nobody = async () => Promise.reject(new Error('refused'));

  it('should join a running instance without touching the database', async () => {
    const { deps, opened } = setup(running);
    let starts = 0;

    const code = await launchDesktop(3500, async () => void starts++, deps);

    expect(code).toBe(0);
    expect(starts).toBe(0);
    expect(opened).toEqual(['http://127.0.0.1:3500']);
  });

  it('should start the server and only then open the browser', async () => {
    const { deps, opened } = setup(nobody);
    const openedBeforeStart: number[] = [];

    const code = await launchDesktop(
      3500,
      async () => void openedBeforeStart.push(opened.length),
      deps,
    );

    expect(code).toBeNull();
    expect(openedBeforeStart).toEqual([0]);
    expect(opened).toEqual(['http://127.0.0.1:3500']);
  });

  it('should report a server that cannot start', async () => {
    const { deps, opened, alerts } = setup(nobody);

    const code = await launchDesktop(3500, async () => Promise.reject(addressInUse), deps);

    expect(code).toBe(1);
    expect(opened).toEqual([]);
    expect(alerts).toHaveLength(1);
  });
});
