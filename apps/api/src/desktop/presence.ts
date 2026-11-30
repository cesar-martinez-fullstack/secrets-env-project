export const PRESENCE_CHECK_MS = 30_000;
const FIRST_BEAT_GRACE_MS = 5 * 60_000;
// Chrome limita a uno por minuto los temporizadores en segundo plano: así se tolera un latido perdido.
const BEAT_GRACE_MS = 3 * 60_000;
const SLEEP_GAP_MS = 3 * PRESENCE_CHECK_MS;

/** Decide si ya no queda ninguna pestaña abierta, a partir de los latidos que envían. */
export class PresenceMonitor {
  private lastSeen: number;
  private lastCheck: number;
  private grace = FIRST_BEAT_GRACE_MS;

  constructor(private readonly now: () => number = Date.now) {
    this.lastSeen = now();
    this.lastCheck = this.lastSeen;
  }

  beat(): void {
    this.lastSeen = this.now();
    this.grace = BEAT_GRACE_MS;
  }

  /** Debe consultarse cada `PRESENCE_CHECK_MS`. */
  shouldStop(): boolean {
    const time = this.now();
    // Tras suspender el equipo el reloj salta: las pestañas aún no han podido enviar su latido.
    if (time - this.lastCheck > SLEEP_GAP_MS) this.lastSeen = time;
    this.lastCheck = time;
    return time - this.lastSeen >= this.grace;
  }
}
