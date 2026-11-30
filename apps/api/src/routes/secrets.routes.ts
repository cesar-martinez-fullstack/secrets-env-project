/**
 * Rutas de secretos: CRUD enmascarado, reveal auditado, importación masiva
 * y exportación multiformato (.env / CSV / PDF).
 */
import { Hono } from 'hono';
import { TOTAL_COUNT_HEADER } from '@secretvault/shared';
import type {
  CreateSecretRequestDto,
  DeleteSecretsRequestDto,
  DeleteSecretsResultDto,
  ImportSecretsRequestDto,
  ImportSecretsResultDto,
  OkDto,
  ReorderSecretsRequestDto,
  RevealSecretDto,
  SecretDto,
  UpdateSecretRequestDto,
} from '@secretvault/shared';
import type { SecretSummary } from '@secretvault/core';
import {
  jsonResponse,
  parseExportFormat,
  parseIdListParam,
  parseIdParam,
  readJsonBody,
  requireIdList,
  requireImportEntries,
  requireInt,
  requireString,
  parseListWindow,
} from '../http/helpers';
import { requireUnlocked, type AppEnv } from '../middleware/auth';
import type { Container } from '../container';
import { EXPORT_FORMATTERS, exportFilename } from '../export/formatters';

export function secretRoutes(container: Container): Hono<AppEnv> {
  const { secretService, config } = container;
  const app = new Hono<AppEnv>();

  app.use('*', requireUnlocked(container));

  const toDto = (s: SecretSummary): SecretDto => ({
    id: s.id,
    environmentId: s.environmentId,
    environmentName: s.environmentName,
    projectName: s.projectName,
    name: s.name,
    maskedValue: s.maskedValue,
    hasValue: s.hasValue,
    hasNote: s.hasNote,
    importedAt: s.importedAt?.toISOString() ?? null,
    position: s.position,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  });

  // Listado (enmascarado) — ?environmentId=1&q=DB_  (q busca en TODOS los ambientes)
  app.get('/', async (c) => {
    const envParam = c.req.query('environmentId');
    const q = c.req.query('q')?.trim() ?? '';
    const environmentId =
      envParam !== undefined && Number.isInteger(Number(envParam)) ? Number(envParam) : undefined;
    const { items, total } = await secretService.list({
      environmentId,
      query: q.length > 0 ? q : undefined,
      ...parseListWindow((name) => c.req.query(name)),
    });
    c.header(TOTAL_COUNT_HEADER, String(total));
    return jsonResponse(c, items.map(toDto));
  });

  app.post('/', async (c) => {
    const body = await readJsonBody<CreateSecretRequestDto>(c);
    const created = await secretService.create(c.get('session').key, {
      environmentId: requireInt(body, 'environmentId'),
      name: requireString(body, 'name'),
      value: requireString(body, 'value'),
      note: typeof body.note === 'string' ? body.note : null,
    });
    return jsonResponse<SecretDto>(c, toDto(created), 201);
  });

  app.patch('/:id', async (c) => {
    const id = parseIdParam(c.req.param('id'));
    const body = await readJsonBody<UpdateSecretRequestDto>(c);
    const updated = await secretService.update(c.get('session').key, id, {
      name: typeof body.name === 'string' ? body.name : undefined,
      value: typeof body.value === 'string' ? body.value : undefined,
      note: body.note === undefined ? undefined : typeof body.note === 'string' ? body.note : null,
    });
    return jsonResponse<SecretDto>(c, toDto(updated));
  });

  app.delete('/:id', async (c) => {
    const id = parseIdParam(c.req.param('id'));
    await secretService.remove(id);
    return jsonResponse<OkDto>(c, { ok: true });
  });

  app.put('/order', async (c) => {
    const body = await readJsonBody<ReorderSecretsRequestDto>(c);
    await secretService.reorder(requireInt(body, 'environmentId'), requireIdList(body, 'ids'));
    return jsonResponse<OkDto>(c, { ok: true });
  });

  app.post('/bulk-delete', async (c) => {
    const body = await readJsonBody<DeleteSecretsRequestDto>(c);
    const deleted = await secretService.removeMany(requireIdList(body, 'ids'));
    return jsonResponse<DeleteSecretsResultDto>(c, { deleted });
  });

  // Reveal: desencripta bajo demanda y audita el acceso.
  app.post('/:id/reveal', async (c) => {
    const id = parseIdParam(c.req.param('id'));
    const secret = await secretService.reveal(c.get('session').key, id);
    const dto: RevealSecretDto = {
      id: secret.id,
      name: secret.name,
      environmentName: secret.environmentName,
      value: secret.value,
      note: secret.note,
    };
    return jsonResponse(c, dto);
  });

  // Importación masiva desde contenido .env.
  app.post('/import', async (c) => {
    const body = await readJsonBody<ImportSecretsRequestDto>(c);
    const { key } = c.get('session');
    const environmentId = requireInt(body, 'environmentId');
    const overwrite = body.overwrite === true;
    const result =
      body.entries === undefined
        ? await secretService.import(key, environmentId, requireString(body, 'content'), overwrite)
        : await secretService.importEntries(key, environmentId, {
            entries: requireImportEntries(body, 'entries'),
            overwrite,
          });
    const dto: ImportSecretsResultDto = result;
    return jsonResponse(c, dto);
  });

  app.get('/export', async (c) => {
    const format = parseExportFormat(c.req.query('format') ?? 'env');
    const { key } = c.get('session');
    const idsParam = c.req.query('ids');
    const { entries, environmentName } =
      idsParam === undefined
        ? await secretService.exportEntries(
            key,
            parseIdParam(c.req.query('environmentId') ?? ''),
            format,
          )
        : await secretService.exportSelected(key, parseIdListParam(idsParam), format);

    const generatedAt = new Date();
    const formatter = EXPORT_FORMATTERS[format];
    const body = formatter.build({
      environmentName,
      generatedAt,
      entries,
      iterations: config.iterations,
    });
    const filename = exportFilename(environmentName, generatedAt, format);
    return new Response(body, {
      headers: {
        'Content-Type': formatter.contentType,
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  });

  return app;
}
