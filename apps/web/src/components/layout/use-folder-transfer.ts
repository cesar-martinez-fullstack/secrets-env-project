import { computed, ref } from 'vue';
import type { EnvironmentDto } from '@secretvault/shared';
import { ApiError } from '@/lib/api';
import { dropAction, FOLDER_DRAG_TYPE, type DropAction } from '@/lib/folder-drag';
import { useDataStore } from '@/stores/data';
import { useToastStore } from '@/stores/toast';
import { useI18n } from '@/i18n/use-i18n';

/** Copiar, pegar, duplicar y arrastrar carpetas. El portapapeles es propio y se pierde al bloquear. */
export function useFolderTransfer(expand: (projectId: number) => void) {
  const data = useDataStore();
  const toast = useToastStore();
  const { t, describeError } = useI18n();
  const copiedId = ref<number | null>(null);
  const dragged = ref<EnvironmentDto | null>(null);
  const dropTarget = ref<number | null>(null);
  let busy = false;

  const copied = computed(
    () => data.environments.find((folder) => folder.id === copiedId.value) ?? null,
  );
  const projectName = (id: number): string =>
    data.projects.find((project) => project.id === id)?.name ?? '';

  async function exclusively(failure: string, work: () => Promise<void>): Promise<boolean> {
    if (busy) return false;
    busy = true;
    try {
      await work();
      return true;
    } catch (error) {
      const taken = error instanceof ApiError && error.code === 'ENVIRONMENT_NAME_TAKEN';
      const hint = taken ? ` ${t('folderMenu.renameFirst')}` : '';
      toast.push('error', failure, describeError(error) + hint);
      return false;
    } finally {
      busy = false;
    }
  }

  function copy(folder: EnvironmentDto): void {
    copiedId.value = folder.id;
    toast.push(
      'info',
      t('folderMenu.copiedTitle', { name: folder.name }),
      t('folderMenu.howToPaste'),
    );
  }

  function copyInto(folder: EnvironmentDto, projectId: number): Promise<boolean> {
    return exclusively(t('folderMenu.copyFailed'), async () => {
      const created = await data.copyFolder(folder.id, projectId, t('folderMenu.copyLabel'));
      expand(projectId);
      const names = { name: created.name, project: projectName(projectId) };
      toast.push('success', t('folderMenu.pastedTitle'), t('folderMenu.pastedBody', names));
    });
  }

  async function paste(projectId: number): Promise<boolean> {
    return copied.value ? copyInto(copied.value, projectId) : false;
  }

  async function moveTo(folder: EnvironmentDto, projectId: number): Promise<void> {
    await exclusively(t('moveEnv.failed'), async () => {
      await data.moveEnvironment(folder.id, projectId);
      expand(projectId);
      const names = { name: folder.name, project: projectName(projectId) };
      toast.push('success', t('moveEnv.doneTitle'), t('moveEnv.doneBody', names));
    });
  }

  const actionFor = (event: DragEvent, projectId: number): DropAction => {
    if (!dragged.value || !event.dataTransfer?.types.includes(FOLDER_DRAG_TYPE)) return null;
    // Como en el explorador: con Ctrl (u Opción en Mac) se copia en vez de mover.
    return dropAction(dragged.value.projectId, projectId, event.ctrlKey || event.altKey);
  };

  function dragStart(event: DragEvent, folder: EnvironmentDto): void {
    dragged.value = folder;
    event.dataTransfer?.setData(FOLDER_DRAG_TYPE, String(folder.id));
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copyMove';
  }

  function dragOver(event: DragEvent, projectId: number): void {
    const action = actionFor(event, projectId);
    dropTarget.value = action ? projectId : null;
    if (!action) return;
    event.preventDefault();
    event.dataTransfer!.dropEffect = action;
  }

  function dragLeave(event: DragEvent): void {
    const zone = event.currentTarget as HTMLElement;
    if (!zone.contains(event.relatedTarget as Node | null)) dropTarget.value = null;
  }

  async function drop(event: DragEvent, projectId: number): Promise<void> {
    const action = actionFor(event, projectId);
    const folder = dragged.value;
    dragEnd();
    if (!action || !folder) return;
    event.preventDefault();
    if (action === 'move') await moveTo(folder, projectId);
    else await copyInto(folder, projectId);
  }

  function dragEnd(): void {
    dragged.value = null;
    dropTarget.value = null;
  }

  return {
    copied,
    dropTarget,
    copy,
    copyInto,
    paste,
    dragStart,
    dragOver,
    dragLeave,
    drop,
    dragEnd,
  };
}
