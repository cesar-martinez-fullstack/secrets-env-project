<script setup lang="ts">
import type { Locale } from '@/i18n/translate';

// Dibujadas: Windows no muestra las banderas emoji, solo las dos letras del país.
defineProps<{ locale: Locale }>();
</script>

<template>
  <svg
    viewBox="0 0 60 40"
    class="h-6 w-9 shrink-0 rounded-sm shadow-sm ring-1 ring-black/10"
    aria-hidden="true"
    :data-testid="`flag-${locale}`"
  >
    <template v-if="locale === 'es'">
      <rect width="60" height="40" fill="#c60b1e" />
      <rect y="10" width="60" height="20" fill="#ffc400" />
    </template>
    <template v-else>
      <rect width="60" height="40" fill="#012169" />
      <path d="M0 0 60 40M60 0 0 40" stroke="#fff" stroke-width="8" />
      <path d="M0 0 60 40M60 0 0 40" stroke="#c8102e" stroke-width="3" />
      <path d="M30 0v40M0 20h60" stroke="#fff" stroke-width="13" />
      <path d="M30 0v40M0 20h60" stroke="#c8102e" stroke-width="8" />
    </template>
  </svg>
</template>
