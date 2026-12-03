/** Rutas públicas EN PROPÓSITO — agregar una aquí es una decisión de seguridad. */
export const PUBLIC_ROUTES = new Set<string>([
  'GET /api/health',
  'GET /api/vault/status',
  // Marca visible antes de desbloquear (logo): solo lectura, sin datos de la bóveda; servido como
  // imagen validada por firma (bytes mágicos) y servida con nosniff.
  'GET /api/settings',
  'GET /api/settings/logo',
  'POST /api/vault/setup',
  'POST /api/vault/unlock',
  'POST /api/vault/lock', // idempotente por diseño (bloquea si hay sesión)
  // Recuperación de acceso: no hay sesión (se olvidó la contraseña). La protege la clave de
  // recuperación de 256 bits + rate limit (10/15 min) + auditoría de los fallos.
  'POST /api/vault/recover',
  // Solo existen en modo escritorio (ADR-0016): se puede apagar con la bóveda bloqueada y el latido
  // no prolonga ninguna sesión. No exponen datos; las protegen hostGuard y originGuard.
  'POST /api/app/presence',
  'POST /api/app/shutdown',
]);

/** Manifest completo de rutas del API (method + path). */
export const ROUTE_MANIFEST: string[] = [
  'GET /api/health',
  'POST /api/app/presence',
  'POST /api/app/shutdown',
  'GET /api/vault/status',
  'POST /api/vault/setup',
  'POST /api/vault/unlock',
  'POST /api/vault/lock',
  'POST /api/vault/change-password',
  'POST /api/vault/recover',
  'POST /api/vault/recovery-key',
  'POST /api/vault/backup',
  'GET /api/projects',
  'POST /api/projects',
  'PATCH /api/projects/:id',
  'DELETE /api/projects/:id',
  'GET /api/environments',
  'POST /api/environments',
  'PATCH /api/environments/:id',
  'POST /api/environments/:id/move',
  'POST /api/environments/:id/copy',
  'DELETE /api/environments/:id',
  'GET /api/secrets',
  'POST /api/secrets',
  'PATCH /api/secrets/:id',
  'DELETE /api/secrets/:id',
  'POST /api/secrets/bulk-delete',
  'PUT /api/secrets/order',
  'POST /api/secrets/:id/reveal',
  'POST /api/secrets/import',
  'POST /api/share/projects/:id/export',
  'POST /api/share/environments/:id/export',
  'POST /api/share/secrets/export',
  'POST /api/share/preview',
  'POST /api/share/import',
  'GET /api/secrets/export',
  'GET /api/audit',
  'GET /api/audit/retention',
  'PUT /api/audit/retention',
  'POST /api/audit/clear',
  'GET /api/security-settings',
  'PUT /api/security-settings',
  'GET /api/security-settings/log-level',
  'PUT /api/security-settings/log-level',
  'POST /api/update/check',
  'GET /api/settings',
  'GET /api/settings/logo',
  'PUT /api/settings/appearance',
  'PUT /api/settings/logo',
  'DELETE /api/settings/logo',
];
