import { useI18n } from '@/i18n/use-i18n';
import { useDesktopStore } from '@/stores/desktop';
import { useToastStore } from '@/stores/toast';

export function useShutdown(): () => Promise<void> {
  const desktop = useDesktopStore();
  const toast = useToastStore();
  const { t, describeError } = useI18n();

  return async () => {
    try {
      await desktop.shutdown();
    } catch (error) {
      toast.push('error', t('desktop.shutdownFailed'), describeError(error));
    }
  };
}
