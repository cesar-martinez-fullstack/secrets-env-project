import { SESSION_PROOF_HEADER } from '@secretvault/shared';

type Requester = (input: string, init?: RequestInit) => Response | Promise<Response>;

const SESSION_COOKIE = /sv_session=([^;]+)/;

/**
 * Para las pruebas que no tratan la prueba de sesión: recuerda la que devuelve cada operación que
 * abre una sesión y la añade a las peticiones con esa cookie que no traen la cabecera. Quien quiera
 * enviar solo la cookie pasa la cabecera vacía, o usa la aplicación sin envolver.
 */
export function trackSessionProof<T extends { request: unknown }>(app: T): T {
  const target = app as unknown as { request: Requester };
  const original = target.request.bind(app);
  const proofs = new Map<string, string>();

  target.request = async (input, init) => {
    const headers = new Headers(init?.headers);
    const sessionId = SESSION_COOKIE.exec(headers.get('cookie') ?? '')?.[1];
    const known = sessionId === undefined ? undefined : proofs.get(sessionId);
    if (known !== undefined && !headers.has(SESSION_PROOF_HEADER)) {
      headers.set(SESSION_PROOF_HEADER, known);
    }
    const response = await original(input, { ...init, headers });

    const opened = SESSION_COOKIE.exec(response.headers.get('set-cookie') ?? '')?.[1];
    if (opened) {
      const body = (await response
        .clone()
        .json()
        .catch(() => null)) as {
        sessionProof?: string;
      } | null;
      if (body?.sessionProof) proofs.set(opened, body.sessionProof);
    }
    return response;
  };
  return app;
}
