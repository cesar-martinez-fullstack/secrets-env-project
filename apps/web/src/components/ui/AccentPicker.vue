<script setup lang="ts">
import { computed } from 'vue';
import { ACCENTS, isCustomAccent, type Accent } from '@secretvault/shared';
import AppIcon from '@/components/AppIcon.vue';
import { readableBase } from '@/lib/accent-palette';
import { useI18n } from '@/i18n/use-i18n';

const props = defineProps<{
  modelValue: Accent;
  /** Prefijo de los `data-testid` y nombre del grupo de opciones. */
  name: string;
}>();

const emit = defineEmits<{ 'update:modelValue': [accent: Accent] }>();

const { t } = useI18n();
const FALLBACK_COLOR = '#4f46e5';

const custom = computed(() => (isCustomAccent(props.modelValue) ? props.modelValue : null));
const adjusted = computed(() => custom.value && readableBase(custom.value) !== custom.value);

function pickCustom(event: Event): void {
  const color = (event.target as HTMLInputElement).value.toLowerCase();
  if (isCustomAccent(color)) emit('update:modelValue', color);
}

const swatch =
  'block h-8 w-8 rounded-full ring-2 ring-offset-2 ring-offset-white transition-transform hover:scale-110 dark:ring-offset-zinc-900';
</script>

<template>
  <div class="space-y-1.5">
    <div class="flex flex-wrap items-center gap-2">
      <label
        v-for="accent in ACCENTS"
        :key="accent"
        class="cursor-pointer"
        :title="t(`settings.accent.${accent}`)"
      >
        <input
          type="radio"
          class="peer sr-only"
          :name="name"
          :value="accent"
          :checked="modelValue === accent"
          :aria-label="t(`settings.accent.${accent}`)"
          :data-testid="`${name}-${accent}`"
          @change="emit('update:modelValue', accent)"
        />
        <span
          class="ring-transparent peer-checked:ring-zinc-900 peer-focus-visible:ring-zinc-500 dark:peer-checked:ring-zinc-100"
          :class="[swatch, `accent-swatch-${accent}`]"
        />
      </label>

      <label class="relative cursor-pointer" :title="t('settings.accentCustom')">
        <input
          type="color"
          class="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
          :value="custom ?? FALLBACK_COLOR"
          :aria-label="t('settings.accentCustom')"
          :data-testid="`${name}-custom`"
          @input="pickCustom"
        />
        <span
          class="pointer-events-none flex items-center justify-center text-white peer-focus-visible:ring-zinc-500"
          :class="[
            swatch,
            custom
              ? 'ring-zinc-900 dark:ring-zinc-100'
              : 'bg-[conic-gradient(#ef4444,#eab308,#22c55e,#06b6d4,#3b82f6,#a855f7,#ef4444)] ring-transparent',
          ]"
          :style="custom ? { backgroundColor: custom } : undefined"
        >
          <AppIcon name="plus" :size="15" class="drop-shadow" />
        </span>
      </label>
    </div>
    <p v-if="custom" class="text-xs text-zinc-500 dark:text-zinc-400" data-testid="accent-note">
      {{ t('settings.accentChosen', { color: custom }) }}
      <template v-if="adjusted"> {{ t('settings.accentAdjusted') }}</template>
    </p>
  </div>
</template>
