import { expect } from 'bun:test';

interface TestApp {
  request: (path: string, init: RequestInit) => Response | Promise<Response>;
}

/** Crea la carpeta con id 1 en el proyecto por defecto, usando la sesión que devolvió el setup. */
export async function addFirstFolder(app: TestApp, setup: Response): Promise<void> {
  const session = /sv_session=[^;]+/.exec(setup.headers.get('set-cookie') ?? '')?.[0] ?? '';
  const response = await app.request('/api/environments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: session },
    body: JSON.stringify({ projectId: 1, name: 'Local' }),
  });
  expect(response.status).toBe(201);
}
