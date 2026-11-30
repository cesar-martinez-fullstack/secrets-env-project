import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '@/lib/api';
import { createDesktopPresence, HEARTBEAT_MS, isNetworkError } from '@/lib/desktop-presence';

/** `stopped`: se apagó desde esta pestaña. `lost`: dejó de responder. */
export type OffReason = 'stopped' | 'lost';

export const useDesktopStore = defineStore('desktop', () => {
  const enabled = ref(false);
  const offReason = ref<OffReason | null>(null);
  let timer: ReturnType<typeof setInterval> | undefined;

  const presence = createDesktopPresence({
    getHealth: api.getHealth,
    sendPresence: api.sendPresence,
    onEnabled: () => (enabled.value = true),
    onLost: () => turnOff('lost'),
  });

  function disconnect(): void {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
  }

  function turnOff(reason: OffReason): void {
    // Un latido en vuelo no debe cambiar el motivo ya mostrado.
    offReason.value ??= reason;
    disconnect();
  }

  async function beat(): Promise<void> {
    if (offReason.value === null && !(await presence.tick())) disconnect();
  }

  function onVisible(): void {
    if (document.visibilityState === 'visible') void beat();
  }

  function connect(): void {
    timer = setInterval(() => void beat(), HEARTBEAT_MS);
    document.addEventListener('visibilitychange', onVisible);
    void beat();
  }

  async function shutdown(): Promise<void> {
    try {
      await api.shutdownApp();
    } catch (error) {
      if (!isNetworkError(error)) throw error;
    }
    turnOff('stopped');
  }

  return { enabled, offReason, connect, shutdown };
});
