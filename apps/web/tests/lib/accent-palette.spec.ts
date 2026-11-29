import { describe, expect, it } from 'bun:test';
import { accentStyle, contrastWithWhite, readableBase } from '@/lib/accent-palette';

const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

describe('custom accent palette', () => {
  it('should measure the contrast against white text', () => {
    expect(contrastWithWhite('#000000')).toBeCloseTo(21, 0);
    expect(contrastWithWhite('#ffffff')).toBeCloseTo(1, 5);
  });

  it.each(['#ffffff', '#ffff00', '#00ff00', '#7fdfff', '#ff8800', '#777777'])(
    'should darken %s until white text is readable on it',
    (color) => {
      expect(contrastWithWhite(readableBase(color))).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('should keep a color that is already readable untouched', () => {
    expect(readableBase('#1d4ed8')).toBe('#1d4ed8');
  });

  it('should define every shade from the readable base', () => {
    const style = accentStyle('#ff8800');

    expect(Object.keys(style)).toEqual(SHADES.map((shade) => `--color-indigo-${shade}`));
    expect(style['--color-indigo-600']).toBe(readableBase('#ff8800'));
  });

  it('should leave the preset accents to the stylesheet', () => {
    expect(accentStyle('teal')).toEqual({});
  });
});
