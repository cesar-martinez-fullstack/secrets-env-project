import { describe, expect, it, mock } from 'bun:test';
import { createPointerGate } from '../../src/lib/pointer-gate';

const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));
const fire = (target: EventTarget, type: string) => target.dispatchEvent(new Event(type));

describe('createPointerGate', () => {
  it('should run at once when no button is being pressed', () => {
    const run = mock();
    createPointerGate(new EventTarget()).afterRelease(run);

    expect(run).toHaveBeenCalledTimes(1);
  });

  it.each(['pointerup', 'pointercancel'])(
    'should wait for %s and let the click land first',
    async (release) => {
      const target = new EventTarget();
      const gate = createPointerGate(target);
      const run = mock();
      fire(target, 'pointerdown');
      gate.afterRelease(run);
      expect(run).not.toHaveBeenCalled();

      fire(target, release);
      expect(run).not.toHaveBeenCalled();
      await nextTask();
      expect(run).toHaveBeenCalledTimes(1);
    },
  );

  it('should run at once again after the button was released', async () => {
    const target = new EventTarget();
    const gate = createPointerGate(target);
    fire(target, 'pointerdown');
    fire(target, 'pointerup');
    const run = mock();
    gate.afterRelease(run);

    expect(run).toHaveBeenCalledTimes(1);
  });

  it('should stop listening once disposed', () => {
    const target = new EventTarget();
    const gate = createPointerGate(target);
    gate.dispose();
    fire(target, 'pointerdown');
    const run = mock();
    gate.afterRelease(run);

    expect(run).toHaveBeenCalledTimes(1);
  });
});
