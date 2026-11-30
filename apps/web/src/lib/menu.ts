import type { IconName } from '@/components/icons';

export interface MenuItem<Id extends string = string> {
  id: Id;
  /** Clave de traducción. */
  label: string;
  icon: IconName;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
}

interface Point {
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
}

const MARGIN = 8;

export function menuPosition(at: Point, size: Size, viewport: Size): Point {
  const clamp = (value: number, length: number, limit: number): number =>
    Math.max(MARGIN, Math.min(value, limit - length - MARGIN));
  return {
    x: clamp(at.x, size.width, viewport.width),
    y: clamp(at.y, size.height, viewport.height),
  };
}

export function nextEnabled(
  items: readonly { disabled?: boolean }[],
  from: number,
  step: 1 | -1,
): number {
  for (let offset = 1; offset <= items.length; offset++) {
    const index = (from + offset * step + items.length * offset) % items.length;
    if (!items[index]?.disabled) return index;
  }
  return from;
}
