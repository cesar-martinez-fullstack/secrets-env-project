<script setup lang="ts" generic="Id extends string">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { menuPosition, nextEnabled, type MenuItem } from '@/lib/menu';
import { useI18n } from '@/i18n/use-i18n';
import type { MessageKey } from '@/i18n/catalogs';

const props = defineProps<{
  items: MenuItem<Id>[];
  x: number;
  y: number;
  label: string;
}>();

const emit = defineEmits<{
  choose: [id: Id];
  /** `restoreFocus`: se cerró con el teclado y el foco debe volver a donde estaba. */
  close: [restoreFocus: boolean];
}>();

const { t } = useI18n();
const menu = ref<HTMLElement | null>(null);
const position = ref({ x: props.x, y: props.y });

const buttons = (): HTMLButtonElement[] => [...(menu.value?.querySelectorAll('button') ?? [])];

function focusFrom(index: number, step: 1 | -1): void {
  buttons()[nextEnabled(props.items, index, step)]?.focus();
}

function onKeydown(event: KeyboardEvent): void {
  const current = buttons().indexOf(document.activeElement as HTMLButtonElement);
  if (event.key === 'Escape' || event.key === 'Tab') emit('close', true);
  else if (event.key === 'ArrowDown') focusFrom(current, 1);
  else if (event.key === 'ArrowUp') focusFrom(current, -1);
  else return;
  event.preventDefault();
  event.stopPropagation();
}

function closeFromOutside(event: Event): void {
  if (!menu.value?.contains(event.target as Node)) emit('close', false);
}

const dismiss = (): void => emit('close', false);
const outsideEvents = ['pointerdown', 'contextmenu'] as const;

onMounted(async () => {
  for (const type of outsideEvents) window.addEventListener(type, closeFromOutside, true);
  window.addEventListener('resize', dismiss);
  window.addEventListener('blur', dismiss);
  const { offsetWidth: width, offsetHeight: height } = menu.value!;
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  position.value = menuPosition({ x: props.x, y: props.y }, { width, height }, viewport);
  await nextTick();
  focusFrom(-1, 1);
});

onBeforeUnmount(() => {
  for (const type of outsideEvents) window.removeEventListener(type, closeFromOutside, true);
  window.removeEventListener('resize', dismiss);
  window.removeEventListener('blur', dismiss);
});
</script>

<template>
  <Teleport to="body">
    <div
      ref="menu"
      role="menu"
      :aria-label="label"
      class="fixed z-50 min-w-56 rounded-xl border border-zinc-200 bg-white p-1 text-sm shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
      :style="{ left: `${position.x}px`, top: `${position.y}px` }"
      data-testid="context-menu"
      @keydown="onKeydown"
      @contextmenu.prevent
    >
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        role="menuitem"
        :disabled="item.disabled"
        class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left outline-none focus:bg-zinc-100 enabled:hover:bg-zinc-100 disabled:opacity-40 dark:focus:bg-zinc-800 dark:enabled:hover:bg-zinc-800"
        :class="item.danger ? 'text-red-600 dark:text-red-400' : 'text-zinc-700 dark:text-zinc-200'"
        :data-testid="`menu-${item.id}`"
        @click="emit('choose', item.id)"
      >
        <AppIcon :name="item.icon" :size="14" class="shrink-0 opacity-70" />
        <span class="flex-1">{{ t(item.label as MessageKey) }}</span>
        <kbd v-if="item.shortcut" class="font-sans text-xs text-zinc-400">{{ item.shortcut }}</kbd>
      </button>
    </div>
  </Teleport>
</template>
