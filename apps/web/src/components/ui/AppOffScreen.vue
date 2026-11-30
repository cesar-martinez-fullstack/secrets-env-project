<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue';
import { useI18n } from '@/i18n/use-i18n';
import type { OffReason } from '@/stores/desktop';

defineProps<{ reason: OffReason }>();

const { t } = useI18n();
</script>

<template>
  <main
    class="flex min-h-screen items-center justify-center bg-zinc-50 p-4 dark:bg-zinc-950"
    role="status"
    data-testid="app-off"
  >
    <div class="card w-full max-w-sm p-8 text-center">
      <AppIcon name="power" :size="28" class="mx-auto mb-4 text-zinc-400" />
      <h1 class="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
        {{ reason === 'stopped' ? t('desktop.stoppedTitle') : t('desktop.lostTitle') }}
      </h1>
      <p class="mt-2 text-sm text-zinc-500 dark:text-zinc-400">{{ t('desktop.reopen') }}</p>
    </div>
  </main>
</template>
