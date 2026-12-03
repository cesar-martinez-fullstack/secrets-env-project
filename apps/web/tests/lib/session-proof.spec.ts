import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import {
  clearSessionProof,
  clearSessionProofIf,
  readSessionProof,
  saveSessionProof,
} from '@/lib/session-proof';

class MemoryStorage {
  private readonly values = new Map<string, string>();
  getItem = (key: string): string | null => this.values.get(key) ?? null;
  setItem = (key: string, value: string): void => void this.values.set(key, value);
  removeItem = (key: string): void => void this.values.delete(key);
}

const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: new MemoryStorage(),
    configurable: true,
  });
});

afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original);
  else Reflect.deleteProperty(globalThis, 'localStorage');
});

describe('session proof storage', () => {
  it('should read nothing before one is saved', () => {
    expect(readSessionProof()).toBeNull();
  });

  it('should return what was saved, read again on every call', () => {
    saveSessionProof('first');
    expect(readSessionProof()).toBe('first');

    // Otra pestaña desbloqueó: se ve sin recargar.
    localStorage.setItem('sv:session-proof', 'second');
    expect(readSessionProof()).toBe('second');
  });

  it('should forget it when cleared', () => {
    saveSessionProof('first');
    clearSessionProof();
    expect(readSessionProof()).toBeNull();
  });

  it('should only clear the proof that was actually rejected', () => {
    saveSessionProof('new session');

    clearSessionProofIf('old session');
    expect(readSessionProof()).toBe('new session');

    clearSessionProofIf('new session');
    expect(readSessionProof()).toBeNull();
  });

  it('should not throw when the storage is not available', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: () => {
          throw new Error('blocked');
        },
        setItem: () => {
          throw new Error('blocked');
        },
        removeItem: () => {
          throw new Error('blocked');
        },
      },
      configurable: true,
    });

    expect(() => saveSessionProof('x')).not.toThrow();
    expect(readSessionProof()).toBeNull();
    expect(() => clearSessionProof()).not.toThrow();
  });
});
