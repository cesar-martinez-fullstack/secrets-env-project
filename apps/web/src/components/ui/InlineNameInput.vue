<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { createInlineName, type InlineResult, type InlineTrigger } from '@/lib/inline-name';
import { createPointerGate } from '@/lib/pointer-gate';
import { useI18n } from '@/i18n/use-i18n';

const props = defineProps<{
  initial: string;
  label: string;
  placeholder: string;
  maxLength: number;
  save: (name: string, trigger: InlineTrigger) => Promise<unknown>;
}>();

const emit = defineEmits<{ done: [result: InlineResult] }>();

const { describeError } = useI18n();
const draft = ref(props.initial);
const input = ref<HTMLInputElement | null>(null);
const pointer = createPointerGate(window);
let mounted = false;

const editor = createInlineName({
  initial: props.initial,
  save: (name, trigger) => props.save(name, trigger),
  done: (result) => emit('done', result),
  describe: describeError,
});

onMounted(() => {
  mounted = true;
  input.value?.focus();
  input.value?.select();
});

// Al quitarse el campo el navegador dispara «blur», que no debe volver a guardar.
onBeforeUnmount(() => {
  mounted = false;
  pointer.dispose();
});

function onEnter(event: KeyboardEvent): void {
  if (!event.isComposing) void editor.confirm(draft.value, 'enter');
}

function onBlur(): void {
  if (mounted) pointer.afterRelease(() => void editor.confirm(draft.value, 'blur'));
}
</script>

<template>
  <div class="min-w-0 flex-1">
    <input
      ref="input"
      v-model="draft"
      type="text"
      class="w-full rounded-md border bg-white px-2 py-1 text-sm text-zinc-900 outline-none dark:bg-zinc-950 dark:text-zinc-100"
      :class="editor.error() ? 'border-red-500' : 'border-indigo-500'"
      :aria-label="label"
      :aria-invalid="editor.error() !== ''"
      :placeholder="placeholder"
      :maxlength="maxLength"
      autocomplete="off"
      spellcheck="false"
      data-testid="inline-name"
      @input="editor.edited()"
      @keydown.enter.prevent="onEnter"
      @keydown.esc.prevent.stop="editor.cancel()"
      @blur="onBlur"
    />
    <p
      v-if="editor.error()"
      role="alert"
      class="mt-1 text-xs text-red-600 dark:text-red-400"
      data-testid="inline-name-error"
    >
      {{ editor.error() }}
    </p>
  </div>
</template>
