import { SESSION_PROOF_HEADER, TOTAL_COUNT_HEADER } from '@secretvault/shared';
import { clearSessionProofIf, readSessionProof } from './session-proof';
/**
 * Cliente HTTP tipado hacia el backend Hono. Lanza ApiError con el código de
 * error del protocolo; emite `sv:locked` cuando la bóveda se bloquea.
 */
import type {
  ApiErrorBody,
  AuditQueryResultDto,
  CopyEnvironmentRequestDto,
  CreateEnvironmentRequestDto,
  CreateProjectRequestDto,
  RenameEnvironmentRequestDto,
  MoveEnvironmentRequestDto,
  SessionSecurityDto,
  SortOrder,
  LogLevelDto,
  UpdateLogLevelRequestDto,
  UpdateSessionSecurityRequestDto,
  RenameProjectRequestDto,
  CreateSecretRequestDto,
  EnvironmentDto,
  ExportFormat,
  HealthDto,
  ProjectDto,
  AuditRetentionDto,
  ClearAuditRequestDto,
  ClearAuditResultDto,
  CreateBackupRequestDto,
  UpdateAuditRetentionRequestDto,
  DeleteSecretsResultDto,
  UpdateCheckDto,
  ImportSecretsRequestDto,
  ImportSecretsResultDto,
  OkDto,
  OpenedSessionDto,
  RecoverVaultResponseDto,
  RecoveryKeyDto,
  ShareExportRequestDto,
  ShareSecretsExportRequestDto,
  ShareFileDto,
  ShareImportRequestDto,
  ShareImportResultDto,
  SharePreviewDto,
  SharePreviewRequestDto,
  RevealSecretDto,
  SecretDto,
  UpdateSecretRequestDto,
  SetLogoRequestDto,
  SettingsDto,
  UpdateAppearanceRequestDto,
  SetupVaultResponseDto,
  UnlockVaultResponseDto,
  ValidationIssue,
  VaultStatusDto,
} from '@secretvault/shared';

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly issues?: ValidationIssue[],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const LOCKED_EVENT = 'sv:locked';

interface DownloadedFile {
  filename: string;
  blob: Blob;
}

export interface ListSecretsParams {
  environmentId?: number;
  q?: string;
  order?: SortOrder;
  limit?: number;
  offset?: number;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  return (await send(path, init)).body as T;
}

/** Cabecera con la prueba de sesión guardada; se lee en cada petición (ADR-0017). */
function sessionHeaders(proof: string | null): Record<string, string> {
  return proof === null ? {} : { [SESSION_PROOF_HEADER]: proof };
}

async function send(
  path: string,
  init: RequestInit = {},
): Promise<{ body: unknown; headers: Headers }> {
  let response: Response;
  const proof = readSessionProof();
  try {
    response = await fetch(path, {
      credentials: 'same-origin',
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...sessionHeaders(proof),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', 'No hay conexión con el servidor.', 0);
  }

  const text = await response.text();
  const body = text.length > 0 ? parseJsonOrNull(text) : null;

  if (!response.ok) throw toApiError(response.status, body, proof);

  return { body, headers: response.headers };
}

function toApiError(status: number, body: unknown, sentProof: string | null): ApiError {
  const errorBody = body as ApiErrorBody | null;
  const code = errorBody?.error?.code ?? 'INTERNAL_ERROR';
  const message = errorBody?.error?.message ?? `Error HTTP ${status}`;
  if (code === 'VAULT_LOCKED') {
    clearSessionProofIf(sentProof);
    window.dispatchEvent(new Event(LOCKED_EVENT));
  }
  return new ApiError(code, message, status, errorBody?.error?.issues);
}

function parseJsonOrNull(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Respuesta binaria (descarga): los errores siguen llegando como JSON. */
async function requestFile(
  path: string,
  init: RequestInit,
  fallbackName: string,
): Promise<DownloadedFile> {
  let response: Response;
  const proof = readSessionProof();
  try {
    response = await fetch(path, {
      credentials: 'same-origin',
      ...init,
      headers: { 'Content-Type': 'application/json', ...sessionHeaders(proof), ...init.headers },
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', 'No hay conexión con el servidor.', 0);
  }
  if (!response.ok) {
    throw toApiError(response.status, parseJsonOrNull(await response.text()), proof);
  }

  const disposition = response.headers.get('Content-Disposition') ?? '';
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallbackName;
  return { filename, blob: await response.blob() };
}

export const api = {
  // ── Aplicación ────────────────────────────────────────────────────────
  getHealth: () => request<HealthDto>('/api/health'),

  sendPresence: () => request<null>('/api/app/presence', { method: 'POST' }),

  shutdownApp: () => request<null>('/api/app/shutdown', { method: 'POST' }),

  // ── Bóveda ────────────────────────────────────────────────────────────
  getVaultStatus: () => request<VaultStatusDto>('/api/vault/status'),

  setupVault: (masterPassword: string) =>
    request<SetupVaultResponseDto>('/api/vault/setup', {
      method: 'POST',
      body: JSON.stringify({ masterPassword }),
    }),

  unlockVault: (masterPassword: string) =>
    request<UnlockVaultResponseDto>('/api/vault/unlock', {
      method: 'POST',
      body: JSON.stringify({ masterPassword }),
    }),

  recoverVault: (recoveryKey: string, newPassword: string) =>
    request<RecoverVaultResponseDto>('/api/vault/recover', {
      method: 'POST',
      body: JSON.stringify({ recoveryKey, newPassword }),
    }),

  regenerateRecoveryKey: (currentPassword: string) =>
    request<RecoveryKeyDto>('/api/vault/recovery-key', {
      method: 'POST',
      body: JSON.stringify({ currentPassword }),
    }),

  downloadBackup: (currentPassword: string) =>
    requestFile(
      '/api/vault/backup',
      {
        method: 'POST',
        body: JSON.stringify({ currentPassword } satisfies CreateBackupRequestDto),
      },
      'secretvault-backup.db',
    ),

  lockVault: () => request<OkDto>('/api/vault/lock', { method: 'POST' }),

  changeMasterPassword: (currentPassword: string, newPassword: string) =>
    request<OpenedSessionDto>('/api/vault/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  // ── Proyectos ─────────────────────────────────────────────────────────
  listProjects: () => request<ProjectDto[]>('/api/projects'),

  createProject: (name: string) =>
    request<ProjectDto>('/api/projects', {
      method: 'POST',
      body: JSON.stringify({ name } satisfies CreateProjectRequestDto),
    }),

  renameProject: (id: number, name: string) =>
    request<ProjectDto>(`/api/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name } satisfies RenameProjectRequestDto),
    }),

  deleteProject: (id: number) => request<OkDto>(`/api/projects/${id}`, { method: 'DELETE' }),

  // ── Ambientes ─────────────────────────────────────────────────────────
  listEnvironments: () => request<EnvironmentDto[]>('/api/environments'),

  createEnvironment: (projectId: number, name: string) =>
    request<EnvironmentDto>('/api/environments', {
      method: 'POST',
      body: JSON.stringify({ projectId, name } satisfies CreateEnvironmentRequestDto),
    }),

  renameEnvironment: (id: number, name: string) =>
    request<EnvironmentDto>(`/api/environments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name } satisfies RenameEnvironmentRequestDto),
    }),

  getLogLevel: () => request<LogLevelDto>('/api/security-settings/log-level'),

  updateLogLevel: (body: UpdateLogLevelRequestDto) =>
    request<LogLevelDto>('/api/security-settings/log-level', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  getSessionSecurity: () => request<SessionSecurityDto>('/api/security-settings'),

  updateSessionSecurity: (body: UpdateSessionSecurityRequestDto) =>
    request<SessionSecurityDto>('/api/security-settings', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  moveEnvironment: (id: number, projectId: number) =>
    request<EnvironmentDto>(`/api/environments/${id}/move`, {
      method: 'POST',
      body: JSON.stringify({ projectId } satisfies MoveEnvironmentRequestDto),
    }),

  copyEnvironment: (id: number, target: CopyEnvironmentRequestDto) =>
    request<EnvironmentDto>(`/api/environments/${id}/copy`, {
      method: 'POST',
      body: JSON.stringify(target),
    }),

  deleteEnvironment: (id: number) =>
    request<OkDto & { deletedSecrets: number }>(`/api/environments/${id}`, { method: 'DELETE' }),

  // ── Secretos ──────────────────────────────────────────────────────────
  listSecrets: async (params: ListSecretsParams = {}) => {
    const search = new URLSearchParams();
    for (const [name, value] of Object.entries(params)) {
      if (value !== undefined && value !== '') search.set(name, String(value));
    }
    const { body, headers } = await send(`/api/secrets?${search.toString()}`);
    const items = body as SecretDto[];
    return { items, total: Number(headers.get(TOTAL_COUNT_HEADER) ?? items.length) };
  },

  createSecret: (payload: CreateSecretRequestDto) =>
    request<SecretDto>('/api/secrets', { method: 'POST', body: JSON.stringify(payload) }),

  updateSecret: (id: number, patch: UpdateSecretRequestDto) =>
    request<SecretDto>(`/api/secrets/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),

  deleteSecret: (id: number) => request<OkDto>(`/api/secrets/${id}`, { method: 'DELETE' }),

  getAuditRetention: () => request<AuditRetentionDto>('/api/audit/retention'),

  updateAuditRetention: (maxEvents: number, currentPassword: string) =>
    request<AuditRetentionDto>('/api/audit/retention', {
      method: 'PUT',
      body: JSON.stringify({ maxEvents, currentPassword } satisfies UpdateAuditRetentionRequestDto),
    }),

  clearAudit: (currentPassword: string) =>
    request<ClearAuditResultDto>('/api/audit/clear', {
      method: 'POST',
      body: JSON.stringify({ currentPassword } satisfies ClearAuditRequestDto),
    }),

  /** `scope` es `environmentId=<n>` o `ids=<n>,<n>`. */
  exportSecrets: (scope: string, format: ExportFormat) =>
    requestFile(
      `/api/secrets/export?${scope}&format=${format}`,
      {},
      `secretvault-export.${format}`,
    ),

  checkForUpdate: () => request<UpdateCheckDto>('/api/update/check', { method: 'POST' }),

  reorderSecrets: (environmentId: number, ids: number[]) =>
    request<OkDto>('/api/secrets/order', {
      method: 'PUT',
      body: JSON.stringify({ environmentId, ids }),
    }),

  deleteSecrets: (ids: number[]) =>
    request<DeleteSecretsResultDto>('/api/secrets/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),

  revealSecret: (id: number) =>
    request<RevealSecretDto>(`/api/secrets/${id}/reveal`, { method: 'POST' }),

  importSecrets: (payload: ImportSecretsRequestDto) =>
    request<ImportSecretsResultDto>('/api/secrets/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // ── Ajustes ───────────────────────────────────────────────────────────
  getSettings: () => request<SettingsDto>('/api/settings'),

  setLogo: (data: string) =>
    request<SettingsDto>('/api/settings/logo', {
      method: 'PUT',
      body: JSON.stringify({ data } satisfies SetLogoRequestDto),
    }),

  updateAppearance: (appearance: UpdateAppearanceRequestDto) =>
    request<SettingsDto>('/api/settings/appearance', {
      method: 'PUT',
      body: JSON.stringify(appearance),
    }),

  removeLogo: () => request<SettingsDto>('/api/settings/logo', { method: 'DELETE' }),

  // ── Compartir ─────────────────────────────────────────────────────────
  exportShare: (target: 'projects' | 'environments', id: number, passphrase: string) =>
    request<ShareFileDto>(`/api/share/${target}/${id}/export`, {
      method: 'POST',
      body: JSON.stringify({ passphrase } satisfies ShareExportRequestDto),
    }),

  exportSharedSecrets: (ids: number[], passphrase: string) =>
    request<ShareFileDto>('/api/share/secrets/export', {
      method: 'POST',
      body: JSON.stringify({ ids, passphrase } satisfies ShareSecretsExportRequestDto),
    }),

  previewShare: (payload: SharePreviewRequestDto) =>
    request<SharePreviewDto>('/api/share/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  importShare: (payload: ShareImportRequestDto) =>
    request<ShareImportResultDto>('/api/share/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // ── Auditoría ─────────────────────────────────────────────────────────
  listAudit: (limit = 100, offset = 0) =>
    request<AuditQueryResultDto>(`/api/audit?limit=${limit}&offset=${offset}`),
};

export const LISTEN_LOCKED = LOCKED_EVENT;
