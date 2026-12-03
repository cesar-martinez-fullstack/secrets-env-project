/**
 * DTOs del protocolo HTTP. Las fechas viajan como ISO-8601 (string).
 * Los valores de secretos NUNCA viajan en estos DTOs salvo en la respuesta
 * explícita de "reveal" (y en los archivos de exportación, bajo demanda).
 */
import type { Appearance } from './appearance';
import type { AuditEventType, ExportFormat, LogLevel } from './constants';

export interface ApiErrorBody {
  error: { code: string; message: string; issues?: { field: string; message: string }[] };
}

export interface HealthDto {
  status: 'ok';
  app: 'SecretVault';
  /** La instancia admite latidos y apagado desde la interfaz. */
  desktop: boolean;
}

export interface VaultStatusDto {
  initialized: boolean;
  /** `true` si la bóveda admite recuperación con clave de recuperación. */
  recoveryAvailable: boolean;
  unlocked: boolean;
  autoLockMinutes: number;
  pbkdf2Iterations: number;
}

export interface SetupVaultRequestDto {
  masterPassword: string;
}

export interface UnlockVaultRequestDto {
  masterPassword: string;
}

export interface ChangeMasterPasswordRequestDto {
  currentPassword: string;
  newPassword: string;
}

export interface OkDto {
  ok: true;
}

/** Segunda parte de la sesión: la interfaz la guarda y la envía en cada petición (ADR-0017). */
export interface SessionProofDto {
  sessionProof: string;
}

/** Respuesta de una operación que abre una sesión nueva. */
export interface OpenedSessionDto extends SessionProofDto {
  ok: true;
}

/**
 * La clave de recuperación se muestra UNA sola vez (setup, recuperación, actualización de una
 * bóveda anterior o regeneración): el servidor no la guarda y no puede volver a mostrarla.
 */
export interface SetupVaultResponseDto extends OpenedSessionDto {
  recoveryKey: string;
}

export interface UnlockVaultResponseDto extends OpenedSessionDto {
  /** Solo presente cuando una bóveda anterior se actualizó al formato con clave de recuperación. */
  recoveryKey?: string;
}

export interface RecoverVaultRequestDto {
  recoveryKey: string;
  newPassword: string;
}

/** Tras recuperar el acceso la clave usada se reemplaza: esta es la NUEVA clave de recuperación. */
export interface RecoverVaultResponseDto extends OpenedSessionDto {
  recoveryKey: string;
}

export interface SessionSecurityValuesDto {
  autoLockMinutes: number;
  sessionMaxMinutes: number;
  /** 0 desactiva la limpieza del portapapeles. */
  clipboardClearSeconds: number;
}

export interface SessionSecurityDto extends SessionSecurityValuesDto {
  options: Record<keyof SessionSecurityValuesDto, number[]>;
}

export interface UpdateSessionSecurityRequestDto extends SessionSecurityValuesDto {
  currentPassword: string;
}

export interface LogLevelDto {
  level: LogLevel;
  options: LogLevel[];
}

export interface UpdateLogLevelRequestDto {
  currentPassword: string;
  level: LogLevel;
}

export interface AuditRetentionDto {
  maxEvents: number;
  options: number[];
}

export interface UpdateAuditRetentionRequestDto {
  maxEvents: number;
  currentPassword: string;
}

export interface ClearAuditRequestDto {
  currentPassword: string;
}

export interface ClearAuditResultDto {
  deleted: number;
}

export interface CreateBackupRequestDto {
  currentPassword: string;
}

export interface RegenerateRecoveryKeyRequestDto {
  currentPassword: string;
}

export interface RecoveryKeyDto {
  recoveryKey: string;
}

export interface ProjectDto {
  id: number;
  name: string;
  environmentCount: number;
  createdAt: string;
}

export interface CreateProjectRequestDto {
  name: string;
}

export interface RenameProjectRequestDto {
  name: string;
}

export interface EnvironmentDto {
  id: number;
  projectId: number;
  name: string;
  secretCount: number;
  createdAt: string;
}

export interface CreateEnvironmentRequestDto {
  projectId: number;
  name: string;
}

export interface MoveEnvironmentRequestDto {
  projectId: number;
}

export interface CopyEnvironmentRequestDto {
  /** Proyecto de destino; puede ser el mismo, para duplicar. */
  projectId: number;
  name: string;
}

export interface RenameEnvironmentRequestDto {
  name: string;
}

export interface SecretDto {
  id: number;
  environmentId: number;
  environmentName: string;
  projectName: string;
  name: string;
  maskedValue: string;
  hasValue: boolean;
  hasNote: boolean;
  importedAt: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSecretRequestDto {
  environmentId: number;
  name: string;
  value: string;
  note?: string | null;
}

export interface UpdateSecretRequestDto {
  name?: string;
  value?: string;
  note?: string | null;
}

export interface RevealSecretDto {
  id: number;
  name: string;
  environmentName: string;
  value: string;
  note: string | null;
}

export interface ReorderSecretsRequestDto {
  environmentId: number;
  ids: number[];
}

export interface DeleteSecretsRequestDto {
  ids: number[];
}

export interface DeleteSecretsResultDto {
  deleted: number;
}

export interface ImportEntryDto {
  name: string;
  value: string;
  note: string | null;
}

/** `entries` (ya estructuradas) tiene prioridad sobre `content` (texto .env). */
export interface ImportSecretsRequestDto {
  environmentId: number;
  content?: string;
  entries?: ImportEntryDto[];
  overwrite: boolean;
}

export interface ImportSecretsResultDto {
  imported: number;
  updated: number;
  skipped: number;
  invalidLines: number;
}

export interface ExportSecretsQueryDto {
  environmentId: number;
  format: ExportFormat;
}

export interface AuditEventDto {
  id: number;
  type: AuditEventType;
  message: string;
  createdAt: string;
}

export interface AuditQueryResultDto {
  events: AuditEventDto[];
  total: number;
}

export interface ShareExportRequestDto {
  passphrase: string;
}

export interface ShareSecretsExportRequestDto {
  ids: number[];
  passphrase: string;
}

export interface SharePreviewRequestDto {
  content: string;
  passphrase: string;
  projectId?: number | null;
}

export interface ShareImportRequestDto {
  content: string;
  passphrase: string;
  projectId: number | null;
  separateEnvironments: string[];
  overwrite: boolean;
}

export interface SharePreviewEnvironmentDto {
  name: string;
  secretCount: number;
  exists: boolean;
  conflicts: string[];
}

export interface SharePreviewDto {
  projectName: string;
  environments: SharePreviewEnvironmentDto[];
  secretCount: number;
}

export interface ShareImportResultDto {
  projectId: number;
  projectName: string;
  environmentCount: number;
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
}

export interface SettingsDto extends Appearance {
  hasLogo: boolean;
  logoVersion: number | null;
}

export type UpdateAppearanceRequestDto = Appearance;

export interface SetLogoRequestDto {
  data: string;
}

export interface UpdateCheckDto {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseUrl: string;
  checkedAt: string;
}

export interface ShareFileDto {
  filename: string;
  content: string;
}
