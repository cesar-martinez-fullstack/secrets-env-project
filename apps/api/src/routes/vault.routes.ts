/**
 * Rutas de la bóveda: estado, setup, unlock, lock y rotación de contraseña.
 */
import { Hono } from 'hono';
import type {
  ChangeMasterPasswordRequestDto,
  CreateBackupRequestDto,
  OkDto,
  RecoverVaultRequestDto,
  RecoverVaultResponseDto,
  OpenedSessionDto,
  RecoveryKeyDto,
  RegenerateRecoveryKeyRequestDto,
  SetupVaultRequestDto,
  SetupVaultResponseDto,
  UnlockVaultRequestDto,
  UnlockVaultResponseDto,
  VaultStatusDto,
} from '@secretvault/shared';
import { SESSION_PROOF_HEADER } from '@secretvault/shared';
import { hasValidProof } from '../http/session-proof';
import {
  clearSessionCookie,
  getSessionId,
  jsonResponse,
  rateLimited,
  readJsonBody,
  requireString,
  setSessionCookie,
} from '../http/helpers';
import { clientIp, requireUnlocked, type AppEnv } from '../middleware/auth';
import type { Container } from '../container';

function backupFilename(createdAt: Date): string {
  const stamp = createdAt.toISOString().replace(/\D/g, '').slice(0, 14);
  return `secretvault-backup-${stamp}.db`;
}

export function vaultRoutes(container: Container): Hono<AppEnv> {
  const { vaultService, sessionStore, config } = container;
  const unlockLimiter = container.rateLimiters.unlock;

  const app = new Hono<AppEnv>();

  app.get('/status', async (c) => {
    const status = await vaultService.status();
    const sessionId = getSessionId(c);
    const session = sessionId ? await sessionStore.get(sessionId) : null;
    const unlocked =
      session !== null && hasValidProof(session.proof, c.req.header(SESSION_PROOF_HEADER));
    const dto: VaultStatusDto = { ...status, unlocked };
    return jsonResponse(c, dto);
  });

  app.post('/setup', async (c) => {
    const ip = clientIp(c, config.trustProxy);
    const attempt = container.rateLimiters.setup.hit(`setup:${ip}`);
    if (!attempt.allowed) throw rateLimited(attempt.retryAfterSeconds);

    const body = await readJsonBody<SetupVaultRequestDto>(c);
    const masterPassword = requireString(body, 'masterPassword');

    const { session, recoveryKey } = await vaultService.setup(masterPassword);
    container.rateLimiters.setup.reset(`setup:${ip}`);
    setSessionCookie(c, session, config);
    return jsonResponse<SetupVaultResponseDto>(
      c,
      { ok: true, recoveryKey, sessionProof: session.proof },
      201,
    );
  });

  app.post('/unlock', async (c) => {
    const ip = clientIp(c, config.trustProxy);
    const key = `unlock:${ip}`;
    const attempt = unlockLimiter.hit(key);
    if (!attempt.allowed) throw rateLimited(attempt.retryAfterSeconds);

    const body = await readJsonBody<UnlockVaultRequestDto>(c);
    const masterPassword = requireString(body, 'masterPassword');

    // InvalidMasterPasswordError se propaga al onError; el contador ya quedó incrementado.
    const { session, recoveryKey } = await vaultService.unlock(masterPassword);
    unlockLimiter.reset(key);
    setSessionCookie(c, session, config);
    // recoveryKey solo viene al actualizar una bóveda anterior: se muestra UNA vez.
    const opened: UnlockVaultResponseDto = { ok: true, sessionProof: session.proof };
    return jsonResponse<UnlockVaultResponseDto>(
      c,
      recoveryKey ? { ...opened, recoveryKey } : opened,
    );
  });

  app.post('/lock', async (c) => {
    const sessionId = getSessionId(c);
    await vaultService.lock(sessionId);
    clearSessionCookie(c);
    return jsonResponse<OkDto>(c, { ok: true });
  });

  // Pública (no hay sesión que exigir: el usuario olvidó la contraseña). Protegida por la clave de
  // recuperación de 256 bits y por rate limit; ver ROUTE_MANIFEST en protected-routes.spec.ts.
  app.post('/recover', async (c) => {
    const ip = clientIp(c, config.trustProxy);
    const key = `recover:${ip}`;
    const attempt = container.rateLimiters.recover.hit(key);
    if (!attempt.allowed) throw rateLimited(attempt.retryAfterSeconds);

    const body = await readJsonBody<RecoverVaultRequestDto>(c);
    const { session, recoveryKey } = await vaultService.recover(
      requireString(body, 'recoveryKey'),
      requireString(body, 'newPassword'),
    );
    container.rateLimiters.recover.reset(key);
    setSessionCookie(c, session, config);
    return jsonResponse<RecoverVaultResponseDto>(c, {
      ok: true,
      recoveryKey,
      sessionProof: session.proof,
    });
  });

  app.post('/recovery-key', requireUnlocked(container), async (c) => {
    const ip = clientIp(c, config.trustProxy);
    const key = `change:${ip}`;
    const attempt = container.rateLimiters.changePassword.hit(key);
    if (!attempt.allowed) throw rateLimited(attempt.retryAfterSeconds);

    const body = await readJsonBody<RegenerateRecoveryKeyRequestDto>(c);
    const recoveryKey = await vaultService.regenerateRecoveryKey(
      c.get('session').sessionId,
      requireString(body, 'currentPassword'),
    );
    container.rateLimiters.changePassword.reset(key);
    return jsonResponse<RecoveryKeyDto>(c, { recoveryKey });
  });

  // POST (no GET): la contraseña viaja en el cuerpo, nunca en la URL. El binario no pasa por jsonResponse.
  app.post('/backup', requireUnlocked(container), async (c) => {
    const key = `change:${clientIp(c, config.trustProxy)}`; // mismo presupuesto que las demás reautenticaciones
    const attempt = container.rateLimiters.changePassword.hit(key);
    if (!attempt.allowed) throw rateLimited(attempt.retryAfterSeconds);

    const body = await readJsonBody<CreateBackupRequestDto>(c);
    const file = await container.backupService.create(
      c.get('session').sessionId,
      requireString(body, 'currentPassword'),
    );
    container.rateLimiters.changePassword.reset(key);
    return new Response(file.bytes, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${backupFilename(file.createdAt)}"`,
        'Cache-Control': 'no-store',
      },
    });
  });

  app.post('/change-password', requireUnlocked(container), async (c) => {
    const ip = clientIp(c, config.trustProxy);
    const key = `change:${ip}`;
    const attempt = container.rateLimiters.changePassword.hit(key);
    if (!attempt.allowed) throw rateLimited(attempt.retryAfterSeconds);

    const body = await readJsonBody<ChangeMasterPasswordRequestDto>(c);
    const currentPassword = requireString(body, 'currentPassword');
    const newPassword = requireString(body, 'newPassword');

    const session = await vaultService.changeMasterPassword(
      c.get('session').sessionId,
      currentPassword,
      newPassword,
    );
    container.rateLimiters.changePassword.reset(key);
    // Todas las sesiones se cerraron: esta es la nueva.
    setSessionCookie(c, session, config);
    return jsonResponse<OpenedSessionDto>(c, { ok: true, sessionProof: session.proof });
  });

  return app;
}
