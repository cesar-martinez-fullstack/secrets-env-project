import { validateEnvironmentName } from '@secretvault/shared';
import type {
  AuditRepository,
  EnvironmentRepository,
  ProjectRepository,
  SecretRepository,
} from '../ports/repositories';
import type { UnitOfWork } from '../ports/transaction';
import { secretNoteAad, secretValueAad, type VaultCryptoService } from '../ports/crypto';
import type { Environment, Project, SecretRecord } from '../domain/entities';
import {
  EnvironmentNameTakenError,
  EnvironmentNotFoundError,
  ProjectNotFoundError,
  ValidationFailedError,
} from '../domain/errors';

export interface FolderCopyServiceDeps {
  projects: ProjectRepository;
  environments: EnvironmentRepository;
  secrets: SecretRepository;
  crypto: VaultCryptoService;
  audit: AuditRepository;
  unitOfWork: UnitOfWork;
}

export interface FolderCopyTarget {
  projectId: number;
  name: string;
}

export interface FolderCopy extends Environment {
  secretCount: number;
}

type Sealed = Pick<SecretRecord, 'valueEnc' | 'noteEnc'>;

export class FolderCopyService {
  constructor(private readonly deps: FolderCopyServiceDeps) {}

  /** Copia una carpeta y sus secretos. Es atómica: si un secreto falla no queda nada. */
  async copy(key: Uint8Array, sourceId: number, target: FolderCopyTarget): Promise<FolderCopy> {
    return this.deps.unitOfWork.run(async () => {
      const source = await this.deps.environments.findById(sourceId);
      if (!source) throw new EnvironmentNotFoundError(sourceId);
      const project = await this.requireProject(target.projectId);
      const name = await this.requireFreeName(project.id, target.name.trim());

      const created = await this.deps.environments.create(project.id, name);
      const secretCount = await this.copySecrets(key, source.id, created.id);
      await this.deps.audit.record(
        'env.copied',
        `Carpeta «${source.name}» copiada como «${name}» en el proyecto «${project.name}» con ${secretCount} secreto(s).`,
      );
      return { ...created, secretCount };
    });
  }

  private async requireProject(id: number): Promise<Project> {
    const project = await this.deps.projects.findById(id);
    if (!project) throw new ProjectNotFoundError(id);
    return project;
  }

  private async requireFreeName(projectId: number, name: string): Promise<string> {
    const issues = validateEnvironmentName(name);
    if (issues.length > 0) throw new ValidationFailedError(issues);
    const twin = await this.deps.environments.findByName(projectId, name);
    if (twin) throw new EnvironmentNameTakenError(name);
    return name;
  }

  private async copySecrets(key: Uint8Array, from: number, to: number): Promise<number> {
    // En orden manual: cada alta va al final, así la copia conserva el orden elegido.
    const originals = await this.deps.secrets.list({ environmentId: from, order: 'manual' });
    for (const secret of originals) {
      await this.deps.secrets.create({
        environmentId: to,
        name: secret.name,
        importedAt: secret.importedAt,
        ...(await this.reseal(key, secret, to)),
      });
    }
    return originals.length;
  }

  /** Cada blob va ligado a su carpeta (AAD): para la nueva hay que descifrar y volver a cifrar. */
  private async reseal(key: Uint8Array, secret: SecretRecord, to: number): Promise<Sealed> {
    const { crypto } = this.deps;
    const { environmentId: from, name, valueEnc, noteEnc } = secret;
    const value = await crypto.decrypt(key, valueEnc, secretValueAad(from, name));
    const note = noteEnc ? await crypto.decrypt(key, noteEnc, secretNoteAad(from, name)) : null;
    return {
      valueEnc: await crypto.encrypt(key, value, secretValueAad(to, name)),
      noteEnc: note === null ? null : await crypto.encrypt(key, note, secretNoteAad(to, name)),
    };
  }
}
