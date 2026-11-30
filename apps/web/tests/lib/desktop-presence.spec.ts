import { describe, expect, it } from 'bun:test';
import { createDesktopPresence, type DesktopPresenceDeps } from '@/lib/desktop-presence';

const offline = () =>
  Promise.reject(Object.assign(new Error('offline'), { code: 'NETWORK_ERROR' }));

function setup(overrides: Partial<DesktopPresenceDeps> = {}) {
  const calls = { health: 0, beats: 0, lost: 0, enabled: 0 };
  const deps: DesktopPresenceDeps = {
    getHealth: async () => {
      calls.health++;
      return { status: 'ok', app: 'SecretVault', desktop: true };
    },
    sendPresence: async () => void calls.beats++,
    onEnabled: () => void calls.enabled++,
    onLost: () => void calls.lost++,
    ...overrides,
  };
  return { calls, presence: createDesktopPresence(deps) };
}

describe('desktop presence', () => {
  it('should beat on the first tick and ask for the mode only once', async () => {
    const { calls, presence } = setup();

    expect(await presence.tick()).toBe(true);
    expect(await presence.tick()).toBe(true);

    expect(calls).toEqual({ health: 1, beats: 2, lost: 0, enabled: 1 });
  });

  it('should stop ticking without beating outside desktop mode', async () => {
    const { calls, presence } = setup({
      getHealth: async () => ({ status: 'ok', app: 'SecretVault', desktop: false }),
    });

    expect(await presence.tick()).toBe(false);
    expect(calls).toMatchObject({ beats: 0, enabled: 0, lost: 0 });
  });

  it('should retry the health check until it answers', async () => {
    let attempts = 0;
    const { calls, presence } = setup({
      getHealth: () =>
        ++attempts === 1
          ? offline()
          : Promise.resolve({ status: 'ok', app: 'SecretVault', desktop: true }),
    });

    expect(await presence.tick()).toBe(true);
    expect(await presence.tick()).toBe(true);

    expect(calls).toMatchObject({ beats: 1, lost: 0 });
  });

  it('should report the app as lost when a working heartbeat loses the connection', async () => {
    let alive = true;
    const { calls, presence } = setup({
      sendPresence: () => (alive ? Promise.resolve() : offline()),
    });
    await presence.tick();
    alive = false;

    expect(await presence.tick()).toBe(false);
    expect(calls.lost).toBe(1);
  });

  it.each([
    ['it never worked', offline],
    ['the server answers with an error', () => Promise.reject(new Error('HTTP 500'))],
  ])('should keep trying when %s', async (_case, sendPresence) => {
    const { calls, presence } = setup({ sendPresence });

    expect(await presence.tick()).toBe(true);
    expect(await presence.tick()).toBe(true);
    expect(calls.lost).toBe(0);
  });
});
