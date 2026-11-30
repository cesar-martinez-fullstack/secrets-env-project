<script setup lang="ts">
import { MAX_PROJECT_NAME_LENGTH } from '@secretvault/shared';
import { useI18n } from '@/i18n/use-i18n';
import { useDataStore } from '@/stores/data';
import { useToastStore } from '@/stores/toast';
import NameFormModal from '@/components/ui/NameFormModal.vue';

defineProps<{ open: boolean }>();

const emit = defineEmits<{ close: [] }>();

const data = useDataStore();
const toast = useToastStore();
const { t } = useI18n();

async function save(name: string): Promise<void> {
  await data.addProject(name);
  toast.push('success', t('projectForm.createdTitle'), t('projectForm.createdBody', { name }));
}
</script>

<template>
  <NameFormModal
    :open="open"
    :title="t('projectForm.new')"
    :placeholder="t('projectForm.placeholder')"
    :submit-text="t('projectForm.create')"
    :max-length="MAX_PROJECT_NAME_LENGTH"
    :save="save"
    @close="emit('close')"
  />
</template>
