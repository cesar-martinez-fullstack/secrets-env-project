<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { quickAddStep } from '@/lib/quick-add';
import { useDataStore } from '@/stores/data';
import { useToastStore } from '@/stores/toast';
import { useI18n } from '@/i18n/use-i18n';

const props = defineProps<{ environmentId: number }>();

const data = useDataStore();
const toast = useToastStore();
const { t, describeError } = useI18n();

const name = ref('');
const value = ref('');
const visible = ref(false);
const submitting = ref(false);
const nameInput = ref<HTMLInputElement | null>(null);
const valueInput = ref<HTMLInputElement | null>(null);

// La confirmación va en el propio botón: un aviso flotante taparía el valor al crear varios seguidos.
const CONFIRMATION_MS = 1_500;
const justCreated = ref('');
let confirmationTimer: ReturnType<typeof setTimeout> | undefined;

function confirmCreated(created: string): void {
  clearTimeout(confirmationTimer);
  justCreated.value = created;
  confirmationTimer = setTimeout(() => (justCreated.value = ''), CONFIRMATION_MS);
}

onBeforeUnmount(() => clearTimeout(confirmationTimer));

async function submit(): Promise<void> {
  if (submitting.value) return;
  const step = quickAddStep(name.value, value.value);
  if (step === 'create') return create();
  if (step === 'invalid-name') {
    toast.push('error', t('secretForm.saveFailed'), t('quickAdd.invalidName'));
  }
  (step === 'value' ? valueInput : nameInput).value?.focus();
}

async function create(): Promise<void> {
  const created = name.value.trim();
  submitting.value = true;
  try {
    await data.addSecret({
      environmentId: props.environmentId,
      name: created,
      value: value.value,
      note: null,
    });
    name.value = '';
    value.value = '';
    visible.value = false;
    nameInput.value?.focus();
    confirmCreated(created);
  } catch (error) {
    toast.push('error', t('secretForm.saveFailed'), describeError(error));
  } finally {
    submitting.value = false;
  }
}

const field =
  'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950';
</script>

<template>
  <form
    class="card mx-4 mb-3 flex flex-col gap-2 p-3 sm:mx-6 sm:flex-row sm:items-center"
    :aria-label="t('quickAdd.label')"
    data-testid="quick-add"
    @submit.prevent="submit"
  >
    <input
      ref="nameInput"
      v-model="name"
      type="text"
      :class="field"
      class="sm:flex-1"
      :aria-label="t('quickAdd.name')"
      :placeholder="t('quickAdd.namePlaceholder')"
      autocomplete="off"
      spellcheck="false"
      data-testid="quick-add-name"
      @keydown.enter.prevent="submit"
    />
    <div class="relative sm:flex-1">
      <input
        ref="valueInput"
        v-model="value"
        :type="visible ? 'text' : 'password'"
        :class="field"
        class="pr-10"
        :aria-label="t('quickAdd.value')"
        :placeholder="t('quickAdd.value')"
        autocomplete="new-password"
        data-1p-ignore
        data-lpignore="true"
        spellcheck="false"
        data-testid="quick-add-value"
        @keydown.enter.prevent="submit"
      />
      <button
        type="button"
        class="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-zinc-400 transition-colors hover:text-zinc-700 dark:hover:text-zinc-200"
        :title="visible ? t('secretForm.hide') : t('secretForm.show')"
        :aria-label="visible ? t('secretForm.hide') : t('secretForm.show')"
        @click="visible = !visible"
      >
        <AppIcon :name="visible ? 'eye-off' : 'eye'" :size="15" />
      </button>
    </div>
    <button
      type="submit"
      :disabled="submitting"
      class="inline-flex min-w-28 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-all hover:bg-indigo-700 active:scale-[0.98] disabled:opacity-50"
      data-testid="quick-add-submit"
    >
      <AppIcon
        :name="submitting ? 'loader' : justCreated ? 'check' : 'plus'"
        :size="15"
        :class="{ 'animate-spin': submitting }"
      />
      {{ justCreated ? t('quickAdd.created') : t('quickAdd.create') }}
    </button>
    <span class="sr-only" role="status">
      {{ justCreated ? t('secretForm.savedBody', { name: justCreated }) : '' }}
    </span>
  </form>
</template>
