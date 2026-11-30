import { describe, expect, it } from 'bun:test';
import { quickAddStep } from '../../src/lib/quick-add';

describe('quickAddStep', () => {
  it('should create when both the key and the value are filled', () => {
    expect(quickAddStep('API_KEY', 'abc')).toBe('create');
  });

  it('should ask for the key first, even when a value is already typed', () => {
    expect(quickAddStep('', 'abc')).toBe('name');
    expect(quickAddStep('   ', '')).toBe('name');
  });

  it('should ask for the value when only the key is filled', () => {
    expect(quickAddStep('API_KEY', '')).toBe('value');
  });

  it.each(['mi clave', '1_EMPIEZA_CON_NUMERO', 'con=igual'])(
    'should reject the key %p before asking for the value',
    (name) => {
      expect(quickAddStep(name, '')).toBe('invalid-name');
      expect(quickAddStep(name, 'abc')).toBe('invalid-name');
    },
  );

  it('should accept a value made only of spaces, which is a real value', () => {
    expect(quickAddStep('SEPARADOR', '  ')).toBe('create');
  });
});
