import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { SESSION_PROOF_HEADER } from '@secretvault/shared';
import { api } from '@/lib/api';
import { readSessionProof, saveSessionProof } from '@/lib/session-proof';

class MemoryStorage {
  private readonly values = new Map<string, string>();
  getItem = (key: string): string | null => this.values.get(key) ?? null;
  setItem = (key: string, value: string): void => void this.values.set(key, value);
  removeItem = (key: string): void => void this.values.delete(key);
}

interface Sent {
  path: string;
  headers: Headers;
}

const originals = {
  fetch: globalThis.fetch,
  storage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'),
  window: Object.getOwnPropertyDescriptor(globalThis, 'window'),
};
let sent: Sent[];
let locked: number;

function respond(status: number, body: unknown, headers: Record<string, string> = {}) {
  globalThis.fetch = (async (path: string, init?: RequestInit) => {
    sent.push({ path, headers: new Headers(init?.headers) });
    return new Response(JSON.stringify(body), { status, headers });
  }) as unknown as typeof fetch;
}

beforeEach(() => {
  sent = [];
  locked = 0;
  Object.defineProperty(globalThis, 'localStorage', {
    value: new MemoryStorage(),
    configurable: true,
  });
  Object.defineProperty(globalThis, 'window', {
    value: { dispatchEvent: () => void locked++ },
    configurable: true,
  });
});

afterEach(() => {
  globalThis.fetch = originals.fetch;
  for (const [name, descriptor] of [
    ['localStorage', originals.storage],
    ['window', originals.window],
  ] as const) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
});

describe('api session proof', () => {
  it('should send no proof header before unlocking', async () => {
    respond(200, []);

    await api.listProjects();

    expect(sent[0]!.headers.has(SESSION_PROOF_HEADER)).toBe(false);
  });

  it('should send the stored proof in every request, read at the time of the request', async () => {
    respond(200, []);
    saveSessionProof('one');
    await api.listProjects();
    saveSessionProof('two');
    await api.listProjects();

    expect(sent.map((request) => request.headers.get(SESSION_PROOF_HEADER))).toEqual([
      'one',
      'two',
    ]);
  });

  it('should send the proof when downloading a file', async () => {
    respond(200, {}, { 'Content-Disposition': 'attachment; filename="datos.csv"' });
    saveSessionProof('one');

    const file = await api.exportSecrets('environmentId=3', 'csv');

    expect(sent[0]!.path).toBe('/api/secrets/export?environmentId=3&format=csv');
    expect(sent[0]!.headers.get(SESSION_PROOF_HEADER)).toBe('one');
    expect(file.filename).toBe('datos.csv');
  });

  it('should forget the proof and announce the lock when the server says the vault is locked', async () => {
    respond(401, { error: { code: 'VAULT_LOCKED', message: 'x' } });
    saveSessionProof('stale');

    await expect(api.listProjects()).rejects.toMatchObject({ code: 'VAULT_LOCKED' });

    expect(readSessionProof()).toBeNull();
    expect(locked).toBe(1);
  });

  it('should keep a newer proof saved while a request with the old one was failing', async () => {
    globalThis.fetch = (async () => {
      saveSessionProof('new session'); // otra pestaña desbloqueó mientras tanto
      return new Response(JSON.stringify({ error: { code: 'VAULT_LOCKED', message: 'x' } }), {
        status: 401,
      });
    }) as unknown as typeof fetch;
    saveSessionProof('old session');

    await expect(api.listProjects()).rejects.toMatchObject({ code: 'VAULT_LOCKED' });

    expect(readSessionProof()).toBe('new session');
  });
});
