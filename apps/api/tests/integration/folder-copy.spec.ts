import { afterAll, beforeAll, describe, expect, it, spyOn } from 'bun:test';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../../src/app';
import { trackSessionProof } from '../helpers/session-proof';
import { createContainer, disposeContainer, type Container } from '../../src/container';
import { addFirstFolder } from '../helpers/first-folder';
import { makeTestConfig } from '../helpers/test-config';

let root: string;
let container: Container;
let app: ReturnType<typeof createApp>;
let session = '';
let shopId = 0;

const values = [
  { name: 'ZULU', value: `valor-${randomUUID()}` },
  { name: 'ALFA', value: ['linea uno', 'linea dos "con comillas"'].join('\n') },
  { name: 'VACIA', value: '' },
];
const note = `nota-${randomUUID()}`;

const request = async (method: string, path: string, body?: unknown, cookie = session) =>
  app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json', Cookie: `sv_session=${cookie}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const json = async <T>(method: string, path: string, body?: unknown): Promise<T> =>
  (await (await request(method, path, body)).json()) as T;

interface Folder {
  id: number;
  projectId: number;
  name: string;
  secretCount: number;
}
interface Listed {
  id: number;
  name: string;
  hasNote: boolean;
  hasValue: boolean;
}

const folders = () => json<Folder[]>('GET', '/api/environments');
const secretsOf = (folderId: number, order = 'manual') =>
  json<Listed[]>('GET', `/api/secrets?environmentId=${folderId}&order=${order}`);

async function revealed(folderId: number): Promise<[string, string, string | null][]> {
  const out: [string, string, string | null][] = [];
  for (const secret of await secretsOf(folderId)) {
    const detail = await json<{ value: string; note: string | null }>(
      'POST',
      `/api/secrets/${secret.id}/reveal`,
    );
    out.push([secret.name, detail.value, detail.note]);
  }
  return out;
}

const copy = (folderId: number, projectId: number, name: string, cookie = session) =>
  request('POST', `/api/environments/${folderId}/copy`, { projectId, name }, cookie);

const blobsOf = (folderId: number) =>
  container.db
    .query('SELECT name, value_enc, note_enc FROM secrets WHERE environment_id = ? ORDER BY name')
    .all(folderId) as { name: string; value_enc: Uint8Array; note_enc: Uint8Array | null }[];

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'sv-copy-'));
  container = createContainer(makeTestConfig(root));
  app = trackSessionProof(createApp(container));
  const setup = await request('POST', '/api/vault/setup', { masterPassword: randomUUID() });
  session = /sv_session=([^;]+)/.exec(setup.headers.get('set-cookie') ?? '')?.[1] ?? '';
  await addFirstFolder(app, setup);
  await request('POST', '/api/secrets/import', {
    environmentId: 1,
    entries: values,
    overwrite: false,
  });
  const alfa = (await secretsOf(1)).find((secret) => secret.name === 'ALFA')!;
  await request('PATCH', `/api/secrets/${alfa.id}`, { note });
  shopId = (await json<{ id: number }>('POST', '/api/projects', { name: 'Tienda' })).id;
});

afterAll(() => {
  disposeContainer(container);
  rmSync(root, { recursive: true, force: true });
});

describe('POST /api/environments/:id/copy', () => {
  it('should duplicate a folder with the same values, notes and manual order', async () => {
    const response = await copy(1, 1, 'Local (copia)');

    expect(response.status).toBe(201);
    const created = (await response.json()) as Folder;
    expect(created).toMatchObject({ projectId: 1, name: 'Local (copia)', secretCount: 3 });
    expect(await revealed(created.id)).toEqual(await revealed(1));
    expect((await revealed(created.id)).map(([name]) => name)).toEqual(['ZULU', 'ALFA', 'VACIA']);
  });

  it('should copy into another project keeping the name', async () => {
    const response = await copy(1, shopId, 'Local');

    expect(response.status).toBe(201);
    const created = (await response.json()) as Folder;
    expect(created.projectId).toBe(shopId);
    expect(await revealed(created.id)).toEqual(await revealed(1));
  });

  it('should seal every copy for its new folder, so blobs cannot be swapped back', async () => {
    const created = (await (await copy(1, 1, 'Sellada')).json()) as Folder;
    const original = blobsOf(1);
    const copied = blobsOf(created.id);

    copied.forEach((row, index) => {
      expect(Buffer.from(row.value_enc).equals(Buffer.from(original[index]!.value_enc))).toBe(
        false,
      );
    });
    const target = (await secretsOf(created.id)).find((secret) => secret.name === 'ZULU')!;
    container.db
      .query('UPDATE secrets SET value_enc = ? WHERE id = ?')
      .run(original.find((row) => row.name === 'ZULU')!.value_enc, target.id);
    const swapped = await request('POST', `/api/secrets/${target.id}/reveal`);
    expect(swapped.status).toBeGreaterThanOrEqual(400);
    expect(await swapped.text()).not.toContain(values[0]!.value);
  });

  it('should leave the source untouched', async () => {
    const before = blobsOf(1);
    await copy(1, 1, 'Otra mas');

    expect(blobsOf(1)).toEqual(before);
  });

  it('should refuse a name that already exists in the destination', async () => {
    const before = await folders();
    const response = await copy(1, 1, 'local');

    expect(response.status).toBe(409);
    expect(await folders()).toEqual(before);
  });

  it.each([
    ['a missing folder', 999, 1, 'X', 404],
    ['a missing project', 1, 999, 'X', 404],
    ['a blank name', 1, 1, '   ', 400],
    ['a name that is too long', 1, 1, 'x'.repeat(41), 400],
  ])('should reject %s', async (_case, folderId, projectId, name, status) => {
    expect((await copy(folderId, projectId, name)).status).toBe(status);
  });

  it('should leave nothing behind when one secret fails halfway', async () => {
    const before = await folders();
    const rows = container.db.query('SELECT COUNT(*) AS total FROM secrets').get();
    const sources = blobsOf(1);
    container.db
      .query('UPDATE secrets SET value_enc = ? WHERE environment_id = 1 AND name = ?')
      .run(sources.find((row) => row.name === 'ZULU')!.value_enc, 'VACIA');
    const silenced = spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await copy(1, 1, 'A medias');

    silenced.mockRestore();
    container.db
      .query('UPDATE secrets SET value_enc = ? WHERE environment_id = 1 AND name = ?')
      .run(sources.find((row) => row.name === 'VACIA')!.value_enc, 'VACIA');
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(await folders()).toEqual(before);
    expect(container.db.query('SELECT COUNT(*) AS total FROM secrets').get()).toEqual(rows);
  });

  it('should audit the copy without any value or note', async () => {
    await copy(1, shopId, 'Auditada');
    const audit = await json<{ events: { type: string; message: string }[] }>(
      'GET',
      '/api/audit?limit=200',
    );
    const event = audit.events.find((item) => item.message.includes('Auditada'))!;

    expect(event.type).toBe('env.copied');
    expect(event.message).toContain('3 secreto(s)');
    const all = JSON.stringify(audit);
    expect(all).not.toContain(values[0]!.value);
    expect(all).not.toContain(note);
  });

  it('should require an unlocked vault', async () => {
    expect((await copy(1, 1, 'Sin sesion', 'otra')).status).toBe(401);
  });
});
