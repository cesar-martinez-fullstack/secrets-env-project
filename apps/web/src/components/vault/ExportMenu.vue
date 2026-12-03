<script setup lang="ts">
/**
 * Menú de exportación del ambiente activo: .env, CSV, JSON y PDF estilizado.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { EXPORT_FORMATS } from '@secretvault/shared';
import type { ExportFormat } from '@secretvault/shared';
import AppIcon from '@/components/AppIcon.vue';
import { useDataStore } from '@/stores/data';
import { useSelectionStore } from '@/stores/selection';
import { useI18n } from '@/i18n/use-i18n';
import { api } from '@/lib/api';
import { saveBlob } from '@/lib/download';
import { useToastStore } from '@/stores/toast';
import type { MessageKey } from '@/i18n/catalogs';

const open = ref(false);
const root = ref<HTMLElement | null>(null);
const data = useDataStore();
const selection = useSelectionStore();
const toast = useToastStore();
const { t, describeError } = useI18n();

const exportsSelection = computed(() => selection.count > 0);
const canExport = computed(() => exportsSelection.value || (data.activeEnv?.secretCount ?? 0) > 0);

watch(canExport, (allowed) => {
  if (!allowed) open.value = false;
});

const META: Record<
  ExportFormat,
  { icon: 'download' | 'file-text'; label: MessageKey; description: MessageKey }
> = {
  env: { icon: 'download', label: 'export.env', description: 'export.envHint' },
  csv: { icon: 'download', label: 'export.csv', description: 'export.csvHint' },
  json: { icon: 'download', label: 'export.json', description: 'export.jsonHint' },
  pdf: { icon: 'file-text', label: 'export.pdf', description: 'export.pdfHint' },
  postman: { icon: 'download', label: 'export.postman', description: 'export.postmanHint' },
};

async function exportAs(format: ExportFormat): Promise<void> {
  if (!canExport.value || data.activeEnvId === null) return;
  const scope = exportsSelection.value
    ? `ids=${[...selection.ids].join(',')}`
    : `environmentId=${data.activeEnvId}`;
  open.value = false;
  try {
    const file = await api.exportSecrets(scope, format);
    saveBlob(file.filename, file.blob);
  } catch (error) {
    toast.push('error', t('export.failed'), describeError(error));
  }
}

function onDocumentClick(event: MouseEvent): void {
  if (root.value && !root.value.contains(event.target as Node)) {
    open.value = false;
  }
}

onMounted(() => document.addEventListener('click', onDocumentClick));
onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick));
</script>

<template>
  <div ref="root" class="relative" data-tour="export">
    <button
      type="button"
      class="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-white dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:disabled:hover:bg-zinc-900"
      :disabled="!canExport"
      :title="canExport ? undefined : t('export.nothing')"
      @click="open = !open"
    >
      <AppIcon name="download" :size="15" />
      {{
        exportsSelection ? t('export.selection', { count: selection.count }) : t('export.button')
      }}
    </button>

    <Transition name="menu">
      <div
        v-if="open"
        class="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
      >
        <button
          v-for="format in EXPORT_FORMATS"
          :key="format"
          type="button"
          class="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800"
          @click="exportAs(format)"
        >
          <AppIcon :name="META[format].icon" :size="16" class="text-indigo-500" />
          <span>
            <span class="block text-sm font-medium text-zinc-800 dark:text-zinc-200">{{
              t(META[format].label)
            }}</span>
            <span class="block text-xs text-zinc-400">{{ t(META[format].description) }}</span>
          </span>
        </button>
        <p
          class="border-t border-zinc-100 px-4 py-2 text-[11px] leading-snug text-zinc-400 dark:border-zinc-800"
        >
          {{ t('export.warning') }}
        </p>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.menu-enter-active,
.menu-leave-active {
  transition: all 0.14s ease;
}
.menu-enter-from,
.menu-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}
</style>
