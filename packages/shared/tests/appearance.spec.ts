import { describe, expect, it } from 'bun:test';
import {
  APP_NAME_MAX_LENGTH,
  DEFAULT_APPEARANCE,
  validateAppearance,
  THEME_MODES,
  isAccent,
  isThemeMode,
} from '../src/appearance';

describe('validateAppearance', () => {
  it('should accept the defaults', () => {
    expect(validateAppearance(DEFAULT_APPEARANCE)).toEqual([]);
  });

  it('should accept a name of exactly the maximum length', () => {
    const appName = 'x'.repeat(APP_NAME_MAX_LENGTH);

    expect(validateAppearance({ ...DEFAULT_APPEARANCE, appName })).toEqual([]);
  });

  it.each([
    ['empty', ''],
    ['blank', '   '],
    ['too long', 'x'.repeat(APP_NAME_MAX_LENGTH + 1)],
    ['with a newline', 'a\nb'],
    ['with a tab', 'a\tb'],
    ['not a string', 42],
  ])('should reject a name that is %s', (_label, appName) => {
    const issues = validateAppearance({ ...DEFAULT_APPEARANCE, appName });

    expect(issues.map((issue) => issue.field)).toEqual(['appName']);
  });

  it('should reject an accent or theme outside the allowed lists', () => {
    const issues = validateAppearance({
      ...DEFAULT_APPEARANCE,
      accent: 'red',
      defaultTheme: 'sepia',
    });

    expect(issues.map((issue) => issue.field)).toEqual(['accent', 'defaultTheme']);
  });
});

describe('light by default and custom accents', () => {
  it('should start light and offer only light and dark', () => {
    expect(DEFAULT_APPEARANCE.defaultTheme).toBe('light');
    expect([...THEME_MODES]).toEqual(['light', 'dark']);
    expect(isThemeMode('system')).toBe(false);
  });

  it.each(['#1d4ed8', '#FF8800'.toLowerCase(), '#000000'])(
    'should accept the color %s',
    (color) => {
      expect(isAccent(color)).toBe(true);
    },
  );

  it.each([
    '#fff',
    '#12345',
    '#1234567',
    '#GGGGGG',
    '#ABCDEF',
    'red',
    '#123456; background: url(x)',
    'url(#123456)',
    `#123456${String.fromCharCode(10)}`,
    123456,
  ])('should reject %p as an accent', (value) => {
    expect(isAccent(value)).toBe(false);
  });
});
