<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import {
  MAX_ENVIRONMENT_NAME_LENGTH,
  MAX_PROJECT_NAME_LENGTH,
  type EnvironmentDto,
  type ProjectDto,
} from '@secretvault/shared';
import AppIcon from '@/components/AppIcon.vue';
import InlineNameInput from '@/components/ui/InlineNameInput.vue';
import ContextMenu from '@/components/ui/ContextMenu.vue';
import { useFolderTransfer } from '@/components/layout/use-folder-transfer';
import { folderMenu, projectMenu, type FolderAction } from '@/lib/folder-menu';
import type { InlineResult, InlineTrigger } from '@/lib/inline-name';
import { useDataStore } from '@/stores/data';
import { useI18n } from '@/i18n/use-i18n';

const emit = defineEmits<{
  'create-project': [];
  'delete-project': [project: ProjectDto];
  'move-env': [env: EnvironmentDto];
  'delete-env': [env: EnvironmentDto];
  'share-project': [project: ProjectDto];
  'share-env': [env: EnvironmentDto];
  'import-share': [];
}>();

const data = useDataStore();
const { t } = useI18n();
const collapsed = ref(new Set<number>());

function toggle(projectId: number): void {
  const next = new Set(collapsed.value);
  if (!next.delete(projectId)) next.add(projectId);
  collapsed.value = next;
}

function select(env: EnvironmentDto): void {
  data.activeEnvId = env.id;
  data.query = '';
}

const isActive = (env: EnvironmentDto): boolean => env.id === data.activeEnvId && !data.isSearching;

type Editing = { kind: 'new-folder' | 'folder' | 'project'; id: number };

const editing = ref<Editing | null>(null);
const tree = ref<HTMLElement | null>(null);

const isEditing = (kind: Editing['kind'], id: number): boolean =>
  editing.value?.kind === kind && editing.value.id === id;

function startNewFolder(project: ProjectDto): void {
  if (collapsed.value.has(project.id)) toggle(project.id);
  editing.value = { kind: 'new-folder', id: project.id };
}

async function createFolder(projectId: number, name: string, how: InlineTrigger): Promise<void> {
  const open = how === 'enter';
  await data.addEnvironment(projectId, name, open);
  if (open) data.query = '';
}

async function endEditing(item: string, result: InlineResult): Promise<void> {
  const created = editing.value?.kind === 'new-folder' && result.saved;
  editing.value = null;
  if (!result.byKeyboard) return;
  await nextTick();
  focusItem(created ? `folder-${data.activeEnvId}` : item);
}

function focusItem(item: string): void {
  tree.value?.querySelector<HTMLElement>(`[data-item="${item}"]`)?.focus();
}

const transfer = useFolderTransfer((projectId) => {
  if (collapsed.value.has(projectId)) toggle(projectId);
});
const { dropTarget } = transfer;

type Target = { project: ProjectDto; folder: EnvironmentDto | null };

const itemOf = ({ project, folder }: Target): string =>
  folder ? `folder-${folder.id}` : `project-${project.id}`;

async function pasteInto(projectId: number): Promise<void> {
  if (!(await transfer.paste(projectId))) return;
  await nextTick();
  focusItem(`folder-${data.activeEnvId}`);
}

/** Ctrl+C sobre una carpeta y Ctrl+V sobre un proyecto o carpeta, como en el explorador. */
function onShortcut(event: KeyboardEvent, target: Target): void {
  if (!event.ctrlKey && !event.metaKey) return;
  const key = event.key.toLowerCase();
  if (key === 'c' && target.folder) transfer.copy(target.folder);
  else if (key === 'v') void pasteInto(target.project.id);
  else return;
  event.preventDefault();
}

const menu = ref<(Target & { x: number; y: number }) | null>(null);

const menuItems = computed(() => {
  const canPaste = transfer.copied.value !== null;
  return menu.value?.folder
    ? folderMenu({ canPaste, canMove: data.projects.length > 1 })
    : projectMenu({ canPaste });
});

function openMenu(event: MouseEvent, target: Target): void {
  // Abierto con el teclado no hay puntero: se coloca bajo el elemento.
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const byPointer = event.clientX !== 0 || event.clientY !== 0;
  const at = byPointer ? { x: event.clientX, y: event.clientY } : { x: box.left, y: box.bottom };
  menu.value = { ...target, ...at };
}

function closeMenu(restoreFocus: boolean): void {
  const target = menu.value;
  menu.value = null;
  if (restoreFocus && target) focusItem(itemOf(target));
}

function share({ project, folder }: Target): void {
  if (folder) emit('share-env', folder);
  else emit('share-project', project);
}

function remove({ project, folder }: Target): void {
  if (folder) emit('delete-env', folder);
  else emit('delete-project', project);
}

const menuActions: Record<FolderAction, (target: Target) => void> = {
  new: ({ project }) => startNewFolder(project),
  copy: ({ folder }) => folder && transfer.copy(folder),
  paste: ({ project }) => void pasteInto(project.id),
  duplicate: ({ folder }) => folder && void transfer.copyInto(folder, folder.projectId),
  rename: ({ project, folder }) => {
    editing.value = folder
      ? { kind: 'folder', id: folder.id }
      : { kind: 'project', id: project.id };
  },
  move: ({ folder }) => folder && emit('move-env', folder),
  share,
  delete: remove,
};

function choose(action: FolderAction): void {
  const target = menu.value;
  menu.value = null;
  if (!target) return;
  focusItem(itemOf(target));
  menuActions[action](target);
}

defineExpose({ startNewFolder });

const iconButton = 'rounded-md p-1 text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400';
</script>

<template>
  <aside
    data-tour="sidebar"
    class="flex w-full shrink-0 flex-col border-b border-zinc-200/80 lg:w-64 lg:border-b-0 lg:border-r dark:border-zinc-800"
  >
    <div class="flex items-center justify-between px-4 pb-2 pt-4">
      <h2 class="text-xs font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
        {{ t('sidebar.projects') }}
      </h2>
      <div class="flex items-center gap-0.5">
        <button
          type="button"
          class="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-indigo-600 dark:hover:bg-zinc-800 dark:hover:text-indigo-400"
          :title="t('sidebar.importShare')"
          :aria-label="t('sidebar.importShare')"
          @click="emit('import-share')"
        >
          <AppIcon name="upload" :size="16" />
        </button>
        <button
          type="button"
          class="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-indigo-600 dark:hover:bg-zinc-800 dark:hover:text-indigo-400"
          :title="t('sidebar.newProject')"
          :aria-label="t('sidebar.createProject')"
          @click="emit('create-project')"
        >
          <AppIcon name="plus" :size="16" />
        </button>
      </div>
    </div>

    <nav
      ref="tree"
      class="flex flex-1 flex-col gap-1 overflow-y-auto px-2 pb-2"
      :aria-label="t('sidebar.navLabel')"
    >
      <section
        v-for="project in data.projects"
        :key="project.id"
        :data-testid="`project-${project.id}`"
        class="rounded-xl"
        :class="
          dropTarget === project.id &&
          'bg-indigo-50/70 ring-2 ring-indigo-400 dark:bg-indigo-950/40'
        "
        @dragover="transfer.dragOver($event, project.id)"
        @dragleave="transfer.dragLeave"
        @drop="transfer.drop($event, project.id)"
      >
        <div v-if="isEditing('project', project.id)" class="flex items-start gap-1.5 px-2 py-1">
          <AppIcon name="chevron-down" :size="14" class="mt-2 shrink-0 text-zinc-400" />
          <InlineNameInput
            :initial="project.name"
            :label="t('sidebar.renameProject', { name: project.name })"
            :placeholder="t('projectForm.placeholder')"
            :max-length="MAX_PROJECT_NAME_LENGTH"
            :save="(name) => data.renameProject(project.id, name)"
            @done="(result) => endEditing(`project-${project.id}`, result)"
          />
        </div>

        <div v-else class="group relative">
          <button
            type="button"
            :data-item="`project-${project.id}`"
            class="flex w-full items-center gap-1.5 rounded-xl px-2 py-1.5 text-left text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800/70"
            :aria-expanded="!collapsed.has(project.id)"
            :aria-label="
              t('sidebar.projectSummary', { name: project.name, count: project.environmentCount })
            "
            @click="toggle(project.id)"
            @keydown.f2.prevent="editing = { kind: 'project', id: project.id }"
            @keydown="onShortcut($event, { project, folder: null })"
            @contextmenu.prevent="openMenu($event, { project, folder: null })"
          >
            <AppIcon
              name="chevron-down"
              :size="14"
              class="shrink-0 text-zinc-400 transition-transform"
              :class="{ '-rotate-90': collapsed.has(project.id) }"
            />
            <span class="min-w-0 flex-1 truncate">{{ project.name }}</span>
            <span class="text-[11px] tabular-nums text-zinc-400">{{
              project.environmentCount
            }}</span>
          </button>

          <div
            class="absolute right-1.5 top-1/2 hidden -translate-y-1/2 items-center gap-0.5 rounded-lg bg-white p-0.5 shadow-sm group-hover:flex dark:bg-zinc-900"
          >
            <button
              type="button"
              :class="iconButton"
              :title="t('sidebar.newEnvIn', { name: project.name })"
              :aria-label="t('sidebar.newEnvIn', { name: project.name })"
              @click.stop="startNewFolder(project)"
            >
              <AppIcon name="plus" :size="14" />
            </button>
            <button
              type="button"
              :class="iconButton"
              :title="t('sidebar.shareTitle', { name: project.name })"
              :aria-label="t('sidebar.shareProject', { name: project.name })"
              @click.stop="emit('share-project', project)"
            >
              <AppIcon name="share" :size="14" />
            </button>
            <button
              type="button"
              :class="iconButton"
              :title="t('sidebar.renameTitle', { name: project.name })"
              :aria-label="t('sidebar.renameProject', { name: project.name })"
              @click.stop="editing = { kind: 'project', id: project.id }"
            >
              <AppIcon name="pencil" :size="14" />
            </button>
            <button
              type="button"
              class="rounded-md p-1 text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
              :title="t('sidebar.deleteTitle', { name: project.name })"
              :aria-label="t('sidebar.deleteProject', { name: project.name })"
              @click.stop="emit('delete-project', project)"
            >
              <AppIcon name="trash" :size="14" />
            </button>
          </div>
        </div>

        <div
          v-show="!collapsed.has(project.id)"
          class="ml-3 flex flex-col gap-0.5 border-l border-zinc-200 pl-1.5 dark:border-zinc-800"
        >
          <div
            v-if="isEditing('new-folder', project.id)"
            class="flex items-start gap-2 px-2.5 py-1"
          >
            <AppIcon name="folder" :size="15" class="mt-1.5 shrink-0 opacity-70" />
            <InlineNameInput
              initial=""
              :label="t('sidebar.newEnvIn', { name: project.name })"
              :placeholder="t('envForm.placeholder')"
              :max-length="MAX_ENVIRONMENT_NAME_LENGTH"
              :save="(name, how) => createFolder(project.id, name, how)"
              @done="(result) => endEditing(`project-${project.id}`, result)"
            />
          </div>

          <div v-for="env in data.environmentsOf(project.id)" :key="env.id" class="group relative">
            <div v-if="isEditing('folder', env.id)" class="flex items-start gap-2 px-2.5 py-1">
              <AppIcon name="folder" :size="15" class="mt-1.5 shrink-0 opacity-70" />
              <InlineNameInput
                :initial="env.name"
                :label="t('sidebar.renameTitle', { name: env.name })"
                :placeholder="t('envForm.placeholder')"
                :max-length="MAX_ENVIRONMENT_NAME_LENGTH"
                :save="(name) => data.renameEnvironment(env.id, name)"
                @done="(result) => endEditing(`folder-${env.id}`, result)"
              />
            </div>
            <button
              v-else
              type="button"
              :data-item="`folder-${env.id}`"
              class="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-sm transition-colors"
              :class="
                isActive(env)
                  ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800/70'
              "
              @click="select(env)"
              draggable="true"
              @keydown.f2.prevent="editing = { kind: 'folder', id: env.id }"
              @keydown="onShortcut($event, { project, folder: env })"
              @contextmenu.prevent="openMenu($event, { project, folder: env })"
              @dragstart="transfer.dragStart($event, env)"
              @dragend="transfer.dragEnd"
            >
              <AppIcon name="folder" :size="15" class="shrink-0 opacity-70" />
              <span class="min-w-0 flex-1 truncate">{{ env.name }}</span>
              <span
                class="rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums"
                :class="
                  isActive(env)
                    ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300'
                    : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                "
              >
                {{ env.secretCount }}
              </span>
            </button>

            <div
              v-if="!isEditing('folder', env.id)"
              class="absolute right-1.5 top-1/2 hidden -translate-y-1/2 items-center gap-0.5 rounded-lg bg-white p-0.5 shadow-sm group-hover:flex dark:bg-zinc-900"
            >
              <button
                type="button"
                :class="iconButton"
                :title="t('sidebar.shareTitle', { name: env.name })"
                :aria-label="t('sidebar.shareEnv', { name: env.name })"
                @click.stop="emit('share-env', env)"
              >
                <AppIcon name="share" :size="14" />
              </button>
              <button
                v-if="data.projects.length > 1"
                type="button"
                :class="iconButton"
                :title="t('sidebar.moveEnv', { name: env.name })"
                :aria-label="t('sidebar.moveEnv', { name: env.name })"
                @click.stop="emit('move-env', env)"
              >
                <AppIcon name="move" :size="14" />
              </button>
              <button
                type="button"
                :class="iconButton"
                :title="t('sidebar.renameTitle', { name: env.name })"
                @click.stop="editing = { kind: 'folder', id: env.id }"
              >
                <AppIcon name="pencil" :size="14" />
              </button>
              <button
                type="button"
                class="rounded-md p-1 text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
                :title="t('sidebar.deleteTitle', { name: env.name })"
                @click.stop="emit('delete-env', env)"
              >
                <AppIcon name="trash" :size="14" />
              </button>
            </div>
          </div>

          <p
            v-if="
              data.environmentsOf(project.id).length === 0 && !isEditing('new-folder', project.id)
            "
            class="px-2.5 py-1.5 text-xs text-zinc-400"
          >
            {{ t('sidebar.noEnvs') }}
          </p>
        </div>
      </section>

      <p
        v-if="data.projects.length === 0 && !data.loadingEnvs"
        class="px-3 py-4 text-sm text-zinc-400"
      >
        {{ t('sidebar.noProjects') }}
      </p>
    </nav>

    <ContextMenu
      v-if="menu"
      :key="`${itemOf(menu)}-${menu.x}-${menu.y}`"
      :items="menuItems"
      :x="menu.x"
      :y="menu.y"
      :label="menu.folder?.name ?? menu.project.name"
      @choose="choose"
      @close="closeMenu"
    />
  </aside>
</template>
