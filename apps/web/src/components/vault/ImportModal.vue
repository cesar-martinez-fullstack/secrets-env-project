<script setup lang="ts">
/**
 * Modal de importación masiva: pega el contenido de un .env y se parsea
 * localmente (paquete shared) mostrando un resumen antes de importar.
 */
import { computed, ref, watch } from 'vue';
import { detectImportFormat, parseImportFile } from '@secretvault/shared';
import { formatJson, looksLikeJson, tokenizeJson } from '@/lib/json-highlight';
import {
  CURRENT_ENVIRONMENT,
  isDestinationReady,
  newEnvironmentDestination,
} from '@/lib/import-destination';
import type { ImportDestination } from '@/lib/import-destination';
import ImportDestinationField from '@/components/vault/ImportDestinationField.vue';
import type { JsonTokenKind } from '@/lib/json-highlight';
import { useDataStore } from '@/stores/data';
import { useToastStore } from '@/stores/toast';
import { useI18n } from '@/i18n/use-i18n';
import AppIcon from '@/components/AppIcon.vue';
import BaseModal from '@/components/ui/BaseModal.vue';

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
}>();

const data = useDataStore();
const toast = useToastStore();
const { t, describeError } = useI18n();

const MAX_FILE_BYTES = 2 * 1024 * 1024;

const content = ref('');
const fileName = ref<string | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const overwrite = ref(false);
const submitting = ref(false);
const destination = ref<ImportDestination>(CURRENT_ENVIRONMENT);

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    clearFile();
    overwrite.value = false;
    includeEmpty.value = false;
  },
);

const TOKEN_CLASSES: Record<JsonTokenKind, string> = {
  key: 'text-sky-700 dark:text-sky-300',
  string: 'text-emerald-700 dark:text-emerald-400',
  number: 'text-amber-700 dark:text-amber-400',
  literal: 'text-violet-700 dark:text-violet-400',
  punctuation: 'text-zinc-400 dark:text-zinc-500',
  space: '',
};

const sourceName = computed(
  () => fileName.value ?? (looksLikeJson(content.value) ? 'pegado.json' : 'pegado.env'),
);

const parsed = computed(() =>
  content.value.trim().length === 0 ? null : parseImportFile(sourceName.value, content.value),
);

const postman = computed(() => parsed.value?.postman ?? null);

watch(
  () => (postman.value ? `${postman.value.kind}:${postman.value.name}` : null),
  (source) => {
    const projectId = data.activeEnv?.projectId ?? data.projects[0]?.id ?? null;
    destination.value =
      source === null
        ? CURRENT_ENVIRONMENT
        : newEnvironmentDestination(postman.value?.name ?? null, projectId);
  },
);

const targetName = computed(() =>
  destination.value.mode === 'new' ? destination.value.name : (data.activeEnv?.name ?? ''),
);

const formattedJson = computed(() =>
  parsed.value?.format === 'json' && !parsed.value.unreadable ? formatJson(content.value) : null,
);
const jsonTokens = computed(() =>
  formattedJson.value === null ? [] : tokenizeJson(formattedJson.value),
);

const includeEmpty = ref(false);
const emptyCount = computed(
  () => parsed.value?.entries.filter((entry) => entry.value === '').length ?? 0,
);
const chosenEntries = computed(() => {
  const entries = parsed.value?.entries ?? [];
  return includeEmpty.value ? entries : entries.filter((entry) => entry.value !== '');
});

const preview = computed(() => {
  if (!parsed.value) return null;
  const { entries, invalid, duplicates, unreadable } = parsed.value;
  return {
    valid: chosenEntries.value.length,
    invalid,
    duplicates,
    unreadable,
    withNotes: entries.filter((entry) => entry.note !== null).length,
  };
});

const canSubmit = computed(
  () =>
    chosenEntries.value.length > 0 &&
    isDestinationReady(destination.value, data.activeEnvId) &&
    !submitting.value,
);

function clearFile(): void {
  content.value = '';
  fileName.value = null;
}

async function onFile(event: Event): Promise<void> {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  target.value = '';
  if (!file) return;
  if (file.size > MAX_FILE_BYTES) {
    toast.push('error', t('import.failed'), t('import.tooLarge'));
    return;
  }
  const text = await file.text();
  const isJson = detectImportFormat(file.name) === 'json';
  content.value = isJson ? (formatJson(text) ?? text) : text;
  fileName.value = file.name;
}

async function submit(): Promise<void> {
  const entries = chosenEntries.value;
  if (!canSubmit.value) return;
  const { mode, projectId, name } = destination.value;
  const importedInto = targetName.value;
  submitting.value = true;
  try {
    const result =
      mode === 'new'
        ? await data.importIntoNewEnvironment(projectId!, name.trim(), entries)
        : await data.importSecrets(data.activeEnvId!, entries, overwrite.value);
    const parts: string[] = [];
    if (result.imported > 0) parts.push(t('import.created', { count: result.imported }));
    if (result.updated > 0) parts.push(t('import.updated', { count: result.updated }));
    if (result.skipped > 0) parts.push(t('import.skipped', { count: result.skipped }));
    toast.push(
      'success',
      t('import.doneTitle'),
      parts.length > 0
        ? t('import.summary', { parts: parts.join(', '), env: importedInto })
        : t('import.nothingChanged'),
    );
    emit('close');
  } catch (error) {
    toast.push('error', t('import.failed'), describeError(error));
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <BaseModal :open="open" :title="t('import.title')" max-width="lg" @close="emit('close')">
    <p class="mb-4 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
      {{ t('import.leadStart') }}
      <code class="rounded bg-zinc-100 px-1 py-0.5 font-mono text-xs dark:bg-zinc-800">.env</code
      >{{ t('import.leadMiddle') }}
      <strong class="font-semibold text-zinc-700 dark:text-zinc-300">«{{ targetName }}»</strong
      >{{ t('import.leadEnd') }}
    </p>

    <div class="mb-3 flex flex-wrap items-center gap-2">
      <button
        type="button"
        class="inline-flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
        data-testid="import-choose-file"
        @click="fileInput?.click()"
      >
        <AppIcon name="folder-open" :size="16" />
        {{ t('import.chooseFile') }}
      </button>
      <span
        v-if="fileName"
        class="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
        data-testid="import-file-name"
      >
        {{ fileName }}
        <button
          type="button"
          class="rounded-full hover:text-sky-900 dark:hover:text-sky-100"
          :aria-label="t('import.removeFile')"
          @click="clearFile"
        >
          <AppIcon name="x" :size="12" />
        </button>
      </span>
      <span v-else class="text-xs text-zinc-400">{{ t('import.fileHint') }}</span>
      <input
        ref="fileInput"
        type="file"
        accept=".env,.txt,.csv,.json,text/plain,text/csv,application/json"
        class="hidden"
        data-testid="import-file-input"
        @change="onFile"
      />
    </div>

    <textarea
      v-if="fileName === null"
      v-model="content"
      rows="9"
      spellcheck="false"
      placeholder="DATABASE_URL=postgres://user:pass@localhost:5432/db&#10;API_KEY=sk_live_...&#10;DEBUG=true"
      class="w-full resize-y rounded-xl border border-zinc-200 bg-white p-3 font-mono text-xs leading-relaxed dark:border-zinc-700 dark:bg-zinc-950"
    />

    <pre
      v-if="formattedJson !== null"
      class="mt-3 max-h-64 overflow-auto rounded-xl border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs leading-relaxed dark:border-zinc-700 dark:bg-zinc-950"
      data-testid="import-json-preview"
    ><code><span v-for="(token, index) in jsonTokens" :key="index" :class="TOKEN_CLASSES[token.kind]">{{ token.text }}</span></code></pre>
    <pre
      v-else-if="fileName !== null"
      class="max-h-64 overflow-auto rounded-xl border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs leading-relaxed text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
      data-testid="import-file-preview"
      >{{ content }}</pre>

    <div v-if="preview" class="mt-3 flex flex-wrap items-center gap-2 text-xs">
      <span
        v-if="postman"
        class="rounded-full bg-violet-50 px-2.5 py-1 font-medium text-violet-700 dark:bg-violet-950/60 dark:text-violet-300"
        data-testid="import-postman"
      >
        {{ t(`import.postman.${postman.kind}`) }}{{ postman.name ? ` «${postman.name}»` : '' }}
      </span>
      <span
        v-if="emptyCount > 0"
        class="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-400"
        data-testid="import-empty-count"
      >
        {{ t('import.emptyCount', { count: emptyCount }) }}
      </span>
      <span
        v-if="postman && postman.skippedDisabled > 0"
        class="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-400"
      >
        {{ t('import.skippedDisabled', { count: postman.skippedDisabled }) }}
      </span>
      <span
        v-if="preview.unreadable"
        class="rounded-full bg-red-50 px-2.5 py-1 font-medium text-red-700 dark:bg-red-950/60 dark:text-red-400"
        data-testid="import-unreadable"
      >
        {{ t('import.unreadable') }}
      </span>
      <span
        v-if="preview.withNotes > 0"
        class="rounded-full bg-zinc-100 px-2.5 py-1 font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
      >
        {{ t('import.withNotes', { count: preview.withNotes }) }}
      </span>
      <span
        v-if="!preview.unreadable"
        class="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"
      >
        {{ t('import.valid', { count: preview.valid }) }}
      </span>
      <span
        v-if="preview.duplicates > 0"
        class="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-400"
      >
        {{ t('import.duplicates', { count: preview.duplicates }) }}
      </span>
      <span
        v-if="preview.invalid > 0"
        class="rounded-full bg-red-50 px-2.5 py-1 font-medium text-red-700 dark:bg-red-950/60 dark:text-red-400"
      >
        {{ t('import.invalid', { count: preview.invalid }) }}
      </span>
    </div>

    <div
      v-if="emptyCount > 0"
      class="mt-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-sm dark:border-amber-900/60 dark:bg-amber-950/30"
    >
      <label class="flex cursor-pointer items-start gap-2.5">
        <input
          v-model="includeEmpty"
          type="checkbox"
          class="mt-0.5 h-4 w-4 accent-indigo-600"
          data-testid="import-include-empty"
        />
        <span class="font-medium text-zinc-700 dark:text-zinc-300">{{
          t('import.includeEmpty', { count: emptyCount })
        }}</span>
      </label>
      <p class="mt-1 pl-6.5 text-xs text-zinc-500 dark:text-zinc-400">
        {{ t(postman ? 'import.emptyHintPostman' : 'import.emptyHint') }}
      </p>
    </div>

    <p
      v-if="postman && preview?.valid === 0"
      class="mt-3 text-xs text-amber-700 dark:text-amber-400"
      data-testid="import-nothing"
    >
      {{ t('import.nothingToImport') }}
    </p>

    <ImportDestinationField
      v-if="postman && preview && preview.valid > 0"
      v-model="destination"
      :projects="data.projects"
      :current-name="data.activeEnv?.name ?? null"
    />

    <label
      v-if="destination.mode === 'current'"
      class="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-zinc-200 p-3 text-sm dark:border-zinc-700"
    >
      <input v-model="overwrite" type="checkbox" class="mt-0.5 h-4 w-4 accent-indigo-600" />
      <span>
        <span class="font-medium text-zinc-700 dark:text-zinc-300">{{
          t('import.overwrite')
        }}</span>
        <span class="block text-xs text-zinc-400">{{ t('import.overwriteHint') }}</span>
      </span>
    </label>

    <div class="mt-5 flex justify-end gap-2">
      <button
        type="button"
        class="rounded-lg border border-zinc-200 px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
        @click="emit('close')"
      >
        {{ t('common.cancel') }}
      </button>
      <button
        type="button"
        :disabled="!canSubmit"
        class="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-all hover:bg-indigo-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        @click="submit"
      >
        <AppIcon v-if="submitting" name="loader" :size="15" class="animate-spin" />
        <AppIcon v-else name="upload" :size="15" />
        {{ t('import.submit') }}
      </button>
    </div>
  </BaseModal>
</template>
