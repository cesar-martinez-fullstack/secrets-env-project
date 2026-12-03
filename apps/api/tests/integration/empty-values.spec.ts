import { addFirstFolder } from '../helpers/first-folder';
import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../../src/app';
import { trackSessionProof } from '../helpers/session-proof';
import { createContainer, disposeContainer, type Container } from '../../src/container';
import { makeTestConfig } from '../helpers/test-config';

let root: string;
let container: Container;
let app: ReturnType<typeof createApp>;
let session = '';

async function request(method: string, path: string, body?: unknown): Promise<Response> {
  return app.request(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(session ? { Cookie: `sv_session=${session}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const json = async <T>(method: string, path: string, body?: unknown): Promise<T> =>
  (await (await request(method, path, body)).json()) as T;

interface Listed {
  id: number;
  name: string;
  hasValue: boolean;
}

const listOf = (environmentId: number) =>
  json<Listed[]>('GET', `/api/secrets?environmentId=${environmentId}`);

const valueOf = async (id: number) =>
  (await json<{ value: string }>('POST', `/api/secrets/${id}/reveal`)).value;

const importInto = (environmentId: number, entries: object[], overwrite = false) =>
  json<{ imported: number; updated: number; skipped: number; invalidLines: number }>(
    'POST',
    '/api/secrets/import',
    { environmentId, entries, overwrite },
  );

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'sv-empty-'));
  container = createContainer(makeTestConfig(root));
  app = trackSessionProof(createApp(container));
  const res = await request('POST', '/api/vault/setup', { masterPassword: randomUUID() });
  session = /sv_session=([^;]+)/.exec(res.headers.get('set-cookie') ?? '')?.[1] ?? '';
  await addFirstFolder(app, res);
});

afterAll(() => {
  disposeContainer(container);
  rmSync(root, { recursive: true, force: true });
});

describe('variables without a value', () => {
  it('should import them, flag them and reveal an empty text', async () => {
    const result = await importInto(1, [
      { name: 'PENDIENTE', value: '' },
      { name: 'LLENA', value: 'dato' },
    ]);

    expect(result).toMatchObject({ imported: 2, invalidLines: 0 });
    const listed = await listOf(1);
    expect(listed.map((s) => [s.name, s.hasValue])).toEqual([
      ['LLENA', true],
      ['PENDIENTE', false],
    ]);
    expect(await valueOf(listed[1]!.id)).toBe('');
  });

  it('should never let an empty value replace an existing one, even when overwriting', async () => {
    const result = await importInto(1, [{ name: 'LLENA', value: '' }], true);

    expect(result).toMatchObject({ updated: 0, skipped: 1 });
    const [full] = await listOf(1);
    expect(await valueOf(full!.id)).toBe('dato');
  });

  it('should fill a pending one when a value arrives with overwrite', async () => {
    const result = await importInto(1, [{ name: 'PENDIENTE', value: 'ya llegó' }], true);

    expect(result).toMatchObject({ updated: 1 });
    const filled = (await listOf(1)).find((s) => s.name === 'PENDIENTE')!;
    expect([filled.hasValue, await valueOf(filled.id)]).toEqual([true, 'ya llegó']);
  });

  it('should travel in a shared file without erasing values on the other side', async () => {
    const source = await json<{ id: number }>('POST', '/api/projects', { name: 'Origen' });
    const env = await json<{ id: number }>('POST', '/api/environments', {
      projectId: source.id,
      name: 'Local',
    });
    await importInto(env.id, [
      { name: 'LLENA', value: '' },
      { name: 'SOLO_NOMBRE', value: '' },
    ]);
    const passphrase = `frase ${randomUUID()}`;
    const file = await json<{ content: string }>(
      'POST',
      `/api/share/projects/${source.id}/export`,
      {
        passphrase,
      },
    );

    const result = await json<{ importedCount: number; skippedCount: number }>(
      'POST',
      '/api/share/import',
      {
        content: file.content,
        passphrase,
        projectId: 1,
        separateEnvironments: [],
        overwrite: true,
      },
    );

    expect(result).toMatchObject({ importedCount: 1, skippedCount: 1 });
    const kept = (await listOf(1)).find((s) => s.name === 'LLENA')!;
    expect(await valueOf(kept.id)).toBe('dato');
  });

  it('should still require a value when creating or editing by hand', async () => {
    const created = await request('POST', '/api/secrets', {
      environmentId: 1,
      name: 'MANUAL',
      value: '',
    });
    const [first] = await listOf(1);
    const edited = await request('PATCH', `/api/secrets/${first!.id}`, { value: '' });

    expect([created.status, edited.status]).toEqual([400, 400]);
  });
});
