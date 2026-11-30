/**
 * Ciclo de vida en modo escritorio. Son públicas a propósito (ADR-0016): se puede apagar con la
 * bóveda bloqueada y el latido no toca la sesión, así que no retrasa el bloqueo automático.
 */
import { Hono } from 'hono';
import type { AppEnv } from '../middleware/auth';

export interface DesktopControls {
  beat(): void;
  shutdown(): void;
}

// Margen para que la respuesta llegue al navegador antes de cerrar el servidor.
const SHUTDOWN_DELAY_MS = 200;
const NO_STORE = { 'Cache-Control': 'no-store' };

export function appRoutes(controls: DesktopControls): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.post('/presence', (c) => {
    controls.beat();
    return c.body(null, 204, NO_STORE);
  });

  app.post('/shutdown', (c) => {
    setTimeout(() => controls.shutdown(), SHUTDOWN_DELAY_MS);
    return c.body(null, 202, NO_STORE);
  });

  return app;
}
