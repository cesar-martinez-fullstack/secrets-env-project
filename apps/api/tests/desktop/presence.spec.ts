import { describe, expect, it } from 'bun:test';
import { PresenceMonitor, PRESENCE_CHECK_MS } from '../../src/desktop/presence';

const MINUTE = 60_000;

function setup() {
  let time = 0;
  const monitor = new PresenceMonitor(() => time);
  /** Advances the clock calling `shouldStop` as often as the server does. */
  const advance = (ms: number): boolean => {
    const target = time + ms;
    let stop = false;
    while (time < target) {
      time = Math.min(target, time + PRESENCE_CHECK_MS);
      stop = monitor.shouldStop();
    }
    return stop;
  };
  return { monitor, advance, jump: (ms: number) => void (time += ms) };
}

describe('PresenceMonitor', () => {
  it('should give the browser five minutes to send the first beat', () => {
    const { advance } = setup();

    expect(advance(5 * MINUTE - 1)).toBe(false);
    expect(advance(1)).toBe(true);
  });

  it('should stop three minutes after the last beat', () => {
    const { monitor, advance } = setup();
    advance(MINUTE);
    monitor.beat();

    expect(advance(3 * MINUTE - 1)).toBe(false);
    expect(advance(1)).toBe(true);
  });

  it('should restart the countdown on every beat', () => {
    const { monitor, advance } = setup();

    for (let i = 0; i < 10; i++) {
      monitor.beat();
      expect(advance(2 * MINUTE)).toBe(false);
    }
  });

  it('should not stop right after the computer wakes up from sleep', () => {
    const { monitor, advance, jump } = setup();
    monitor.beat();
    advance(MINUTE);

    jump(8 * 60 * MINUTE);

    expect(monitor.shouldStop()).toBe(false);
    expect(advance(3 * MINUTE - 1)).toBe(false);
    expect(advance(1)).toBe(true);
  });
});
