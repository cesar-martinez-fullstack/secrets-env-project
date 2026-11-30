import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../../src/app';
import { createContainer, disposeContainer, type Container } from '../../src/container';
import { makeTestConfig } from '../helpers/test-config';

const PASSWORD = ['correct', 'horse', 'battery', 'staple'].join('-');
const ROUTES = ['/api/app/presence', '/api/app/shutdown'];

let rootDir: string;
let containers: Container[];

beforeEach(() => {
  rootDir = mkdtempSync(join(tmpdir(), 'sv-desktop-'));
  containers = [];
});

afterEach(() => {
  containers.forEach(disposeContainer);
  rmSync(rootDir, { recursive: true, force: true });
});

function setup(desktop: boolean) {
  const calls = { beats: 0, shutdowns: 0 };
  const container = createContainer(makeTestConfig(rootDir, { desktop }));
  containers.push(container);
  const app = createApp(container, {
    beat: () => void calls.beats++,
    shutdown: () => void calls.shutdowns++,
  });
  const post = (path: string, headers: Record<string, string> = {}) =>
    app.request(`http://localhost${path}`, { method: 'POST', headers });
  return { app, container, calls, post };
}

const afterShutdownDelay = () => Bun.sleep(300);

describe('desktop lifecycle routes', () => {
  it.each(ROUTES)('should not exist outside desktop mode: %s', async (route) => {
    const { post, calls } = setup(false);

    const response = await post(route);
    await afterShutdownDelay();

    expect(response.status).toBe(404);
    expect(calls).toEqual({ beats: 0, shutdowns: 0 });
  });

  it('should count a heartbeat without a session', async () => {
    const { post, calls } = setup(true);

    const response = await post('/api/app/presence');

    expect(response.status).toBe(204);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(calls.beats).toBe(1);
  });

  it('should answer before shutting down, also with the vault locked', async () => {
    const { post, calls } = setup(true);

    const response = await post('/api/app/shutdown');

    expect(response.status).toBe(202);
    expect(calls.shutdowns).toBe(0);
    await afterShutdownDelay();
    expect(calls.shutdowns).toBe(1);
  });

  it.each([
    ['a foreign Origin', { Origin: 'http://evil.com' }],
    ['an opaque Origin', { Origin: 'null' }],
    ['another local port', { Origin: 'http://localhost:9999' }],
    ['a cross-site fetch', { 'Sec-Fetch-Site': 'cross-site' }],
  ])('should reject both routes from %s', async (_case, headers) => {
    const { post, calls } = setup(true);

    for (const route of ROUTES) {
      const response = await post(route, headers as Record<string, string>);
      expect(response.status).toBe(403);
    }
    await afterShutdownDelay();

    expect(calls).toEqual({ beats: 0, shutdowns: 0 });
  });

  it('should reject both routes for a foreign Host', async () => {
    const { app, calls } = setup(true);

    for (const route of ROUTES) {
      const response = await app.request(`http://evil.com${route}`, { method: 'POST' });
      expect(response.status).toBe(403);
    }

    expect(calls).toEqual({ beats: 0, shutdowns: 0 });
  });

  it('should not extend the session with heartbeats', async () => {
    const { container, app, post } = setup(true);
    await container.vaultService.setup(PASSWORD);
    const unlocked = await app.request('http://localhost/api/vault/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ masterPassword: PASSWORD }),
    });
    const cookie = unlocked.headers.get('set-cookie')!.split(';')[0]!;
    const sessionId = cookie.split('=')[1]!;
    const before = (await container.sessionStore.get(sessionId))!.expiresAt.getTime();

    await Bun.sleep(20);
    const beat = await post('/api/app/presence', { Cookie: cookie });

    expect(beat.status).toBe(204);
    expect((await container.sessionStore.get(sessionId))!.expiresAt.getTime()).toBe(before);
  });

  it('should tell the web app whether it runs in desktop mode', async () => {
    for (const desktop of [true, false]) {
      const { app } = setup(desktop);

      const response = await app.request('http://localhost/api/health');

      expect(await response.json()).toEqual({ status: 'ok', app: 'SecretVault', desktop });
    }
  });
});
