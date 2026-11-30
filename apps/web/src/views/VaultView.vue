<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import type { EnvironmentDto, ProjectDto, SecretDto } from '@secretvault/shared';
import { useDataStore } from '@/stores/data';
import { useVaultStore } from '@/stores/vault';
import { useToastStore } from '@/stores/toast';
import { useTourStore } from '@/stores/tour';
import { useSelectionStore } from '@/stores/selection';
import { useSortStore } from '@/stores/sort';
import { useViewStore } from '@/stores/view';
import { useSecurityStore } from '@/stores/security';
import { PAGE_SIZE } from '@/lib/pagination';
import SecretsPager from '@/components/vault/SecretsPager.vue';
import { summarizeNames } from '@/lib/selection';
import { useI18n } from '@/i18n/use-i18n';
import TopBar from '@/components/layout/TopBar.vue';
import ProjectSidebar from '@/components/layout/ProjectSidebar.vue';
import SecretsTable from '@/components/vault/SecretsTable.vue';
import SecretFormModal from '@/components/vault/SecretFormModal.vue';
import QuickAddSecret from '@/components/vault/QuickAddSecret.vue';
import ImportModal from '@/components/vault/ImportModal.vue';
import ShareExportModal from '@/components/vault/ShareExportModal.vue';
import ShareImportModal from '@/components/vault/ShareImportModal.vue';
import type { ShareTarget } from '@/components/vault/share-target';
import ExportMenu from '@/components/vault/ExportMenu.vue';
import EnvironmentFormModal from '@/components/vault/EnvironmentFormModal.vue';
import ProjectFormModal from '@/components/vault/ProjectFormModal.vue';
import MoveEnvironmentModal from '@/components/vault/MoveEnvironmentModal.vue';
import SecurityModal from '@/components/vault/SecurityModal.vue';
import SettingsModal from '@/components/vault/SettingsModal.vue';
import TourOverlay from '@/components/ui/TourOverlay.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import EmptyState from '@/components/ui/EmptyState.vue';
import AppIcon from '@/components/AppIcon.vue';

const router = useRouter();
const data = useDataStore();
const vault = useVaultStore();
const toast = useToastStore();
const tour = useTourStore();
const selection = useSelectionStore();
const sort = useSortStore();
const view = useViewStore();
const security = useSecurityStore();
const reorderable = computed(() => sort.order === 'manual' && !data.isSearching);
const hasPages = computed(() => data.paged && data.total > PAGE_SIZE);

const listCard = ref<HTMLElement | null>(null);

// Los controles están al pie: sin esto la página nueva se vería empezando por el final.
async function showPage(page: number): Promise<void> {
  await data.goToPage(page);
  await nextTick();
  listCard.value?.scrollIntoView({ block: 'start' });
}

async function reorderSecrets(ids: number[]): Promise<void> {
  if (data.activeEnvId === null) return;
  try {
    await data.reorderSecrets(data.activeEnvId, ids);
  } catch (error) {
    toast.push('error', t('vault.reorderFailed'), describeError(error));
  }
}
const { t, describeError } = useI18n();

// ── Estado de modales ──────────────────────────────────────────────────
const envToMove = ref<EnvironmentDto | null>(null);
const secretModalOpen = ref(false);
const secretModalEditing = ref<SecretDto | null>(null);

const envModalOpen = ref(false);
const envModalEditing = ref<EnvironmentDto | null>(null);
const envModalProjectId = ref<number | null>(null);

const projectModalOpen = ref(false);
const projectModalEditing = ref<ProjectDto | null>(null);

const importOpen = ref(false);
const shareTarget = ref<ShareTarget | null>(null);
const shareImportOpen = ref(false);
const securityOpen = ref(false);
const settingsOpen = ref(false);

const confirmState = ref<{
  open: boolean;
  title: string;
  message: string;
  danger: boolean;
  confirmText: string;
  action: (() => Promise<void>) | null;
}>({
  open: false,
  title: '',
  message: '',
  danger: true,
  confirmText: '',
  action: null,
});

watch(
  () => vault.pendingRecoveryKey,
  async (key) => {
    if (key !== null) return;
    await nextTick();
    tour.startIfRequested();
  },
  { immediate: true },
);

watch(
  () => data.secrets,
  (secrets) => selection.prune(secrets.map((secret) => secret.id)),
);

// ── Auto-lock informativo en la UI ─────────────────────────────────────
const minutesLeft = ref(0);
let lockTimer: ReturnType<typeof setInterval> | null = null;

onMounted(() => {
  data.init();
  // Si falla se usa el valor por defecto, que sí vacía el portapapeles.
  void security.load().catch(() => undefined);
  // Recordatorio visual del auto-lock (el backend es la fuente de verdad).
  lockTimer = setInterval(() => {
    void vault.refreshStatus().then((status) => {
      if (status && !status.unlocked) {
        void security.clearClipboard();
        void router.replace('/');
      }
    });
  }, 60_000);
});

onBeforeUnmount(() => {
  if (lockTimer) clearInterval(lockTimer);
});

async function handleLock(): Promise<void> {
  await security.clearClipboard();
  await vault.lock();
  toast.push('info', t('vault.lockedTitle'), t('vault.lockedBody'));
  await router.replace('/');
}

function openCreateSecret(): void {
  secretModalEditing.value = null;
  secretModalOpen.value = true;
}

function openEditSecret(secret: SecretDto): void {
  secretModalEditing.value = secret;
  secretModalOpen.value = true;
}

function openCreateProject(): void {
  projectModalEditing.value = null;
  projectModalOpen.value = true;
}

function openRenameProject(project: ProjectDto): void {
  projectModalEditing.value = project;
  projectModalOpen.value = true;
}

function askDeleteProject(project: ProjectDto): void {
  if (project.environmentCount > 0) {
    toast.push(
      'info',
      t('vault.projectHasEnvsTitle'),
      t('vault.projectHasEnvsBody', { count: project.environmentCount, name: project.name }),
    );
    return;
  }
  confirmState.value = {
    open: true,
    title: t('vault.deleteProjectTitle'),
    message: t('vault.deleteProjectMessage', { name: project.name }),
    danger: true,
    confirmText: t('vault.deleteProjectConfirm', { name: project.name }),
    action: async () => {
      await data.deleteProject(project.id);
      toast.push(
        'success',
        t('vault.projectDeleted'),
        t('vault.projectDeletedBody', { name: project.name }),
      );
    },
  };
}

function openCreateEnv(project: ProjectDto): void {
  envModalEditing.value = null;
  envModalProjectId.value = project.id;
  envModalOpen.value = true;
}

function openCreateFirstEnv(): void {
  const first = data.projects[0];
  if (first) openCreateEnv(first);
  else openCreateProject();
}

const hasList = computed(() => data.environments.length > 0 || data.isSearching);

function openRenameEnv(env: EnvironmentDto): void {
  envModalEditing.value = env;
  envModalProjectId.value = env.projectId;
  envModalOpen.value = true;
}

function askDeleteEnv(env: EnvironmentDto): void {
  confirmState.value = {
    open: true,
    title: t('vault.deleteEnvTitle'),
    message: t('vault.deleteEnvMessage', { name: env.name, count: env.secretCount }),
    danger: true,
    confirmText: t('vault.deleteProjectConfirm', { name: env.name }),
    action: async () => {
      await data.deleteEnvironment(env.id);
      toast.push('success', t('vault.envDeleted'), t('vault.envDeletedBody', { name: env.name }));
    },
  };
}

function askDeleteSecret(secret: SecretDto): void {
  confirmState.value = {
    open: true,
    title: t('vault.deleteSecretTitle'),
    message: t('vault.deleteSecretMessage', { name: secret.name, env: secret.environmentName }),
    danger: true,
    confirmText: t('vault.delete'),
    action: async () => {
      await data.removeSecret(secret.id);
      toast.push(
        'success',
        t('vault.secretDeleted'),
        t('vault.secretDeletedBody', { name: secret.name }),
      );
    },
  };
}

function shareSelected(): void {
  const chosen = data.secrets.filter((secret) => selection.ids.has(secret.id));
  if (new Set(chosen.map((secret) => secret.projectName)).size > 1) {
    toast.push('info', t('vault.shareMixedTitle'), t('vault.shareMixedBody'));
    return;
  }
  shareTarget.value = {
    kind: 'secrets',
    ids: chosen.map((secret) => secret.id),
    name: t('shareExport.selection', { count: chosen.length }),
  };
}

function askDeleteSelected(): void {
  const chosen = data.secrets.filter((secret) => selection.ids.has(secret.id));
  const names = chosen.map((secret) =>
    data.isSearching ? `${secret.name} (${secret.environmentName})` : secret.name,
  );
  confirmState.value = {
    open: true,
    title: t('vault.bulkDeleteTitle'),
    message: t('vault.bulkDeleteMessage', {
      count: chosen.length,
      names: summarizeNames(names, (count) => t('vault.bulkDeleteMore', { count })),
    }),
    danger: true,
    confirmText: t('vault.bulkDeleteConfirm', { count: chosen.length }),
    action: async () => {
      const deleted = await data.removeSecrets(chosen.map((secret) => secret.id));
      toast.push('success', t('vault.bulkDeleted'), t('vault.bulkDeletedBody', { count: deleted }));
    },
  };
}

async function runConfirm(): Promise<void> {
  try {
    await confirmState.value.action?.();
  } catch (error) {
    toast.push('error', t('vault.error'), describeError(error));
  } finally {
    confirmState.value = { ...confirmState.value, open: false };
  }
}
</script>

<template>
  <div class="flex min-h-screen flex-col bg-zinc-50 dark:bg-zinc-950">
    <TopBar
      @create-secret="openCreateSecret"
      @security="securityOpen = true"
      @settings="settingsOpen = true"
      @lock="handleLock"
    />

    <div class="mx-auto flex w-full max-w-7xl flex-1 flex-col lg:flex-row">
      <ProjectSidebar
        @create-project="openCreateProject"
        @rename-project="openRenameProject"
        @delete-project="askDeleteProject"
        @create-env="openCreateEnv"
        @rename-env="openRenameEnv"
        @move-env="(env) => (envToMove = env)"
        @delete-env="askDeleteEnv"
        @share-project="
          (project) => (shareTarget = { kind: 'projects', id: project.id, name: project.name })
        "
        @share-env="(env) => (shareTarget = { kind: 'environments', id: env.id, name: env.name })"
        @import-share="shareImportOpen = true"
      />

      <!-- Contenido principal -->
      <main class="min-w-0 flex-1">
        <!-- Toolbar del ambiente / búsqueda -->
        <div class="flex flex-wrap items-center justify-between gap-3 px-4 pb-3 pt-5 sm:px-6">
          <div class="min-w-0">
            <template v-if="data.isSearching">
              <h1 class="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                {{ t('vault.resultsFor') }}
                <span class="font-mono text-indigo-600 dark:text-indigo-400"
                  >«{{ data.query.trim() }}»</span
                >
              </h1>
              <p class="text-xs text-zinc-400">{{ t('vault.searchingAll') }}</p>
            </template>
            <template v-else-if="data.activeEnv">
              <h1
                class="truncate text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100"
              >
                {{ data.activeEnv.name }}
              </h1>
              <p class="text-xs text-zinc-400">
                {{ t('vault.envSummary', { count: data.activeEnv.secretCount }) }}
              </p>
            </template>
            <template v-else>
              <h1 class="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                {{ t('vault.title') }}
              </h1>
            </template>
          </div>

          <div v-if="!data.isSearching" class="flex items-center gap-2">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              :disabled="data.activeEnvId === null"
              data-tour="import"
              @click="importOpen = true"
            >
              <AppIcon name="upload" :size="15" />
              {{ t('vault.import') }}
            </button>
            <ExportMenu />
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-sm font-medium text-white shadow-sm shadow-indigo-600/25 transition-all hover:bg-indigo-700 active:scale-[0.98]"
              data-tour="new-secret"
              @click="openCreateSecret"
            >
              <AppIcon name="plus" :size="15" />
              {{ t('vault.new') }}
            </button>
          </div>
        </div>

        <QuickAddSecret
          v-if="data.activeEnvId !== null && !data.isSearching"
          :key="data.activeEnvId"
          :environment-id="data.activeEnvId"
        />

        <div v-if="hasList" ref="listCard" class="card mx-4 mb-10 scroll-mt-20 sm:mx-6">
          <div
            v-if="data.isSearching && data.secrets.length > 0"
            class="border-b border-zinc-100 px-4 py-2 text-xs text-zinc-400 dark:border-zinc-800"
          >
            {{ t('vault.searchCount', { count: data.total }) }}
          </div>
          <SecretsTable
            :secrets="data.secrets"
            :paged="hasPages"
            :loading="data.loadingSecrets"
            :selected="selection.ids"
            :order="sort.order"
            :reorderable="reorderable"
            @edit="openEditSecret"
            @remove="askDeleteSecret"
            @toggle="selection.toggle"
            @set-order="sort.set"
            :view="view.mode"
            @set-view="view.set"
            @reorder="reorderSecrets"
            @toggle-all="selection.toggleAll(data.secrets.map((secret) => secret.id))"
            @clear-selection="selection.clear()"
            @remove-selected="askDeleteSelected"
            @share-selected="shareSelected"
            @create-first="openCreateSecret"
          />
          <SecretsPager
            v-if="hasPages"
            :page="data.page"
            :shown="data.secrets.length"
            :total="data.total"
            :busy="data.loadingSecrets"
            @go="showPage"
          />
        </div>

        <div
          v-if="data.environments.length === 0 && !data.loadingEnvs"
          class="card mx-4 mb-10 sm:mx-6"
        >
          <EmptyState
            icon="folder"
            :title="t('vault.firstEnvTitle')"
            :description="t('vault.firstEnvDescription')"
          >
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-all hover:bg-indigo-700"
              @click="openCreateFirstEnv"
            >
              <AppIcon name="plus" :size="16" />
              {{ t('vault.createEnv') }}
            </button>
          </EmptyState>
        </div>
      </main>
    </div>

    <!-- Modales -->
    <SecretFormModal
      :open="secretModalOpen"
      :editing="secretModalEditing"
      @close="secretModalOpen = false"
    />
    <ImportModal :open="importOpen" @close="importOpen = false" />
    <ShareExportModal
      :open="shareTarget !== null"
      :target="shareTarget"
      @close="shareTarget = null"
    />
    <ShareImportModal :open="shareImportOpen" @close="shareImportOpen = false" />
    <SecurityModal :open="securityOpen" @close="securityOpen = false" />
    <SettingsModal :open="settingsOpen" @close="settingsOpen = false" />
    <ProjectFormModal
      :open="projectModalOpen"
      :editing="projectModalEditing"
      @close="projectModalOpen = false"
    />
    <MoveEnvironmentModal :environment="envToMove" @close="envToMove = null" />
    <EnvironmentFormModal
      :open="envModalOpen"
      :editing="envModalEditing"
      :project-id="envModalProjectId"
      @close="envModalOpen = false"
    />

    <TourOverlay />

    <ConfirmDialog
      :open="confirmState.open"
      :title="confirmState.title"
      :message="confirmState.message"
      :danger="confirmState.danger"
      :confirm-text="confirmState.confirmText"
      @confirm="runConfirm"
      @cancel="confirmState.open = false"
    />
  </div>
</template>
