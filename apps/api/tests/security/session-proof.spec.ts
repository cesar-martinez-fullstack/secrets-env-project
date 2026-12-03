/**
 * La cookie sola no da acceso (ADR-0017): cada petición protegida debe llevar también la prueba de
 * la misma sesión. Se usa la aplicación sin envolver, para poder enviar solo la cookie.
 */
import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SESSION_PROOF_HEADER } from '@secretvault/shared';
import { createApp } from '../../src/app';
import { createContainer, disposeContainer, type Container } from '../../src/container';
import { makeTestConfig } from '../helpers/test-config';
import { PUBLIC_ROUTES, ROUTE_MANIFEST } from './route-manifest';

const PASSWORD = ['correct', 'horse', 'battery', 'staple', '9'].join('-');
const NEW_PASSWORD = ['another', 'long', 'secret', 'phrase', '42'].join('-');
const JSON_HEADERS = { 'Content-Type': 'application/json' };

let rootDir: string;
let container: Container;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  rootDir = mkdtempSync(join(tmpdir(), 'sv-proof-'));
  container = createContainer(makeTestConfig(rootDir));
  app = createApp(container);
});

afterEach(() => {
  disposeContainer(container);
  rmSync(rootDir, { recursive: true, force: true });
});

interface Opened {
  cookie: string;
  proof: string;
}

async function open(path: string, body: object, headers: Record<string, string> = {}) {
  const response = await app.request(path, {
    method: 'POST',
    headers: { ...JSON_HEADERS, ...headers },
    body: JSON.stringify(body),
  });
  expect(response.status).toBeLessThan(300);
  const cookie = /sv_session=[^;]+/.exec(response.headers.get('set-cookie') ?? '')![0];
  const { sessionProof } = (await response.clone().json()) as { sessionProof: string };
  return { opened: { cookie, proof: sessionProof } satisfies Opened, response };
}

const setup = () => open('/api/vault/setup', { masterPassword: PASSWORD }).then((r) => r.opened);
const unlock = () => open('/api/vault/unlock', { masterPassword: PASSWORD }).then((r) => r.opened);

const withSession = (cookie: string, proof?: string): Record<string, string> => ({
  ...JSON_HEADERS,
  Cookie: cookie,
  ...(proof === undefined ? {} : { [SESSION_PROOF_HEADER]: proof }),
});

const get = (path: string, headers: Record<string, string>) => app.request(path, { headers });

describe('session proof', () => {
  it('should accept a request that carries the cookie and the proof of the same session', async () => {
    const { cookie, proof } = await setup();

    const response = await get('/api/projects', withSession(cookie, proof));

    expect(response.status).toBe(200);
  });

  const protectedRoutes = ROUTE_MANIFEST.filter(
    (route) => !PUBLIC_ROUTES.has(route.split('?')[0]!),
  );

  it.each([
    ['without the header', undefined],
    ['with an empty header', ''],
    ['with an invented proof', 'x'.repeat(43)],
  ])(
    'should answer 401 VAULT_LOCKED on every protected route with the cookie %s',
    async (_case, proof) => {
      const { cookie } = await setup();
      const unexpected: string[] = [];

      for (const route of protectedRoutes) {
        const [method, path] = route.split(' ') as [string, string];
        const response = await app.request(path, {
          method,
          headers: withSession(cookie, proof),
          ...(method !== 'GET' && method !== 'DELETE' ? { body: '{}' } : {}),
        });
        const code = ((await response.json()) as { error?: { code: string } }).error?.code;
        if (response.status !== 401 || code !== 'VAULT_LOCKED')
          unexpected.push(`${route} -> ${response.status}`);
      }

      expect(protectedRoutes.length).toBeGreaterThan(30);
      expect(unexpected).toEqual([]);
    },
  );

  it('should not tell which part failed', async () => {
    const { cookie, proof } = await setup();

    const noProof = await get('/api/projects', withSession(cookie));
    const noCookie = await get('/api/projects', withSession('sv_session=inventada', proof));

    expect(await noProof.json()).toEqual(await noCookie.json());
  });

  it('should reject the proof without the cookie', async () => {
    const { proof } = await setup();

    const response = await get('/api/projects', { [SESSION_PROOF_HEADER]: proof });

    expect(response.status).toBe(401);
  });

  it('should not renew the session when the proof is wrong', async () => {
    const { cookie } = await setup();
    const sessionId = cookie.split('=')[1]!;
    const before = (await container.sessionStore.get(sessionId))!.expiresAt.getTime();
    await Bun.sleep(20);

    await get('/api/projects', withSession(cookie, 'x'.repeat(43)));

    expect((await container.sessionStore.get(sessionId))!.expiresAt.getTime()).toBe(before);
  });

  it('should report the vault as unlocked only with the cookie and the proof', async () => {
    const { cookie, proof } = await setup();
    const status = async (headers: Record<string, string>) =>
      ((await (await get('/api/vault/status', headers)).json()) as { unlocked: boolean }).unlocked;

    expect(await status(withSession(cookie, proof))).toBe(true);
    expect(await status(withSession(cookie))).toBe(false);
    expect(await status(withSession(cookie, 'x'.repeat(43)))).toBe(false);
    expect(await status({})).toBe(false);
  });

  it('should send the proof only in the body of the response that opens the session', async () => {
    const { response, opened } = await open('/api/vault/setup', { masterPassword: PASSWORD });

    expect([...response.headers.values()].join(' ')).not.toContain(opened.proof);
  });
});

describe('a single active session', () => {
  it('should close the previous session when the vault is unlocked again', async () => {
    const first = await setup();
    const second = await unlock();

    expect((await get('/api/projects', withSession(first.cookie, first.proof))).status).toBe(401);
    expect((await get('/api/projects', withSession(second.cookie, second.proof))).status).toBe(200);
  });

  it('should not accept the proof of a closed session with the cookie of the new one', async () => {
    const first = await setup();
    const second = await unlock();

    expect((await get('/api/projects', withSession(second.cookie, first.proof))).status).toBe(401);
  });

  it('should close every session when the vault is locked', async () => {
    const { cookie, proof } = await setup();

    const lock = await app.request('/api/vault/lock', {
      method: 'POST',
      headers: withSession(cookie, proof),
    });

    expect(lock.status).toBe(200);
    expect((await get('/api/projects', withSession(cookie, proof))).status).toBe(401);
    expect(await container.sessionStore.count()).toBe(0);
  });

  it('should not close the open session for a made-up cookie', async () => {
    const { cookie, proof } = await setup();

    await app.request('/api/vault/lock', {
      method: 'POST',
      headers: withSession('sv_session=inventada'),
    });

    expect((await get('/api/projects', withSession(cookie, proof))).status).toBe(200);
  });

  it('should close the other sessions when the password changes and hand back a new one', async () => {
    const first = await setup();

    const changed = await open(
      '/api/vault/change-password',
      { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
      withSession(first.cookie, first.proof),
    );

    expect(changed.opened.cookie).not.toBe(first.cookie);
    expect(changed.opened.proof).not.toBe(first.proof);
    expect((await get('/api/projects', withSession(first.cookie, first.proof))).status).toBe(401);
    const renewed = withSession(changed.opened.cookie, changed.opened.proof);
    expect((await get('/api/projects', renewed)).status).toBe(200);
    expect(changed.response.headers.get('set-cookie')!.match(/sv_session=/g)).toHaveLength(1);
  });

  it('should close the open session when access is recovered', async () => {
    const created = await open('/api/vault/setup', { masterPassword: PASSWORD });
    const { recoveryKey } = (await created.response.json()) as { recoveryKey: string };

    const recovered = await open('/api/vault/recover', { recoveryKey, newPassword: NEW_PASSWORD });

    expect(
      (await get('/api/projects', withSession(created.opened.cookie, created.opened.proof))).status,
    ).toBe(401);
    expect(
      (await get('/api/projects', withSession(recovered.opened.cookie, recovered.opened.proof)))
        .status,
    ).toBe(200);
  });
});
