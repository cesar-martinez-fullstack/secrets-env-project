import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { win32 } from 'node:path';
import { openBrowser } from '../../src/desktop/browser';
import { showStartupError } from '../../src/desktop/alert';

let spawn: ReturnType<typeof spyOn<typeof Bun, 'spawn'>> | undefined;

afterEach(() => spawn?.mockRestore());

describe('system helpers when a program cannot be launched', () => {
  const failToSpawn = () => {
    spawn = spyOn(Bun, 'spawn').mockImplementation(() => {
      throw new Error('ENOENT');
    });
    return spawn;
  };

  it('should keep the app running if the browser cannot be opened', async () => {
    const calls = failToSpawn();

    await openBrowser('http://localhost:3500');

    expect(calls).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the browser', () => openBrowser('http://localhost:3500')],
    ['the alert', () => showStartupError('boom')],
  ])('should launch %s from the Windows folder, never from the working one', async (_case, run) => {
    const calls = failToSpawn();

    await run();

    const [command] = calls.mock.calls[0] as unknown as [string[]];
    expect(win32.isAbsolute(command[0]!)).toBe(true);
    expect(command[0]).toContain('System32');
  });

  it('should pass the alert text outside the command line', async () => {
    const calls = failToSpawn();
    const message = "'); Remove-Item x; ('";

    await showStartupError(message);

    const [command, options] = calls.mock.calls[0] as unknown as [
      string[],
      { env: Record<string, string> },
    ];
    expect(command.join(' ')).not.toContain(message);
    expect(options.env.SV_ALERT_TEXT).toBe(message);
  });
});
