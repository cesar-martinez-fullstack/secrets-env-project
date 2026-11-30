import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { openLogFile, MAX_LOG_BYTES } from '../../src/desktop/log-file';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'sv-log-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const logPath = () => join(root, 'logs', 'secretvault.log');

function seed(content: string): void {
  mkdirSync(dirname(logPath()), { recursive: true });
  writeFileSync(logPath(), content);
}

describe('openLogFile', () => {
  it('should create the folder and append one line per entry', () => {
    const log = openLogFile(root);

    log.write('first');
    log.write('second');

    expect(log.path).toBe(logPath());
    expect(readFileSync(logPath(), 'utf8')).toBe('first\nsecond\n');
  });

  it('should keep appending to a small log', () => {
    seed('old\n');

    openLogFile(root).write('new');

    expect(readFileSync(logPath(), 'utf8')).toBe('old\nnew\n');
  });

  it('should rotate a log over the size limit, replacing the previous one', () => {
    seed('x'.repeat(MAX_LOG_BYTES + 1));
    writeFileSync(`${logPath()}.1`, 'older');

    openLogFile(root).write('new');

    expect(readFileSync(logPath(), 'utf8')).toBe('new\n');
    expect(readFileSync(`${logPath()}.1`, 'utf8')).toHaveLength(MAX_LOG_BYTES + 1);
  });

  it('should never throw when the log cannot be written', () => {
    writeFileSync(join(root, 'logs'), 'a file where the folder should be');

    expect(() => openLogFile(root).write('lost')).not.toThrow();
    expect(existsSync(logPath())).toBe(false);
  });
});
