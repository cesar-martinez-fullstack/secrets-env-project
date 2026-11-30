import { describe, expect, it } from 'bun:test';
import { MAX_ENVIRONMENT_NAME_LENGTH } from '@secretvault/shared';
import { copyName } from '../../src/lib/copy-name';
import { dropAction } from '../../src/lib/folder-drag';
import { folderMenu, projectMenu } from '../../src/lib/folder-menu';
import { menuPosition, nextEnabled } from '../../src/lib/menu';

describe('copyName', () => {
  it('should keep the name when it is free in the destination', () => {
    expect(copyName('Hostinger', ['Alegra'], 'copia')).toBe('Hostinger');
  });

  it('should add the label when the name is taken, ignoring case', () => {
    expect(copyName('Hostinger', ['hostinger'], 'copia')).toBe('Hostinger (copia)');
  });

  it('should number further copies', () => {
    const taken = ['Hostinger', 'Hostinger (copia)', 'Hostinger (copia 2)'];

    expect(copyName('Hostinger', taken, 'copia')).toBe('Hostinger (copia 3)');
  });

  it('should shorten a long name so the copy still fits', () => {
    const long = 'x'.repeat(MAX_ENVIRONMENT_NAME_LENGTH);
    const result = copyName(long, [long], 'copia');

    expect(result).toHaveLength(MAX_ENVIRONMENT_NAME_LENGTH);
    expect(result.endsWith(' (copia)')).toBe(true);
  });
});

describe('dropAction', () => {
  it('should move a folder dropped on another project', () => {
    expect(dropAction(1, 2, false)).toBe('move');
  });

  it('should copy instead when the modifier key is held', () => {
    expect(dropAction(1, 2, true)).toBe('copy');
    expect(dropAction(1, 1, true)).toBe('copy');
  });

  it('should do nothing when a folder is dropped on its own project', () => {
    expect(dropAction(1, 1, false)).toBeNull();
  });
});

describe('folder menus', () => {
  const ids = (items: { id: string }[]) => items.map((item) => item.id);

  it('should offer copy, paste, duplicate and the existing actions on a folder', () => {
    expect(ids(folderMenu({ canPaste: true, canMove: true }))).toEqual([
      'copy',
      'paste',
      'duplicate',
      'rename',
      'share',
      'move',
      'delete',
    ]);
  });

  it('should disable paste when nothing was copied', () => {
    const paste = projectMenu({ canPaste: false }).find((item) => item.id === 'paste');

    expect(paste?.disabled).toBe(true);
  });

  it('should hide the move entry when there is nowhere to move to', () => {
    expect(ids(folderMenu({ canPaste: false, canMove: false }))).not.toContain('move');
  });
});

describe('menu behaviour', () => {
  const items = [{ disabled: false }, { disabled: true }, { disabled: false }];

  it('should walk the enabled entries in both directions, wrapping around', () => {
    expect(nextEnabled(items, 0, 1)).toBe(2);
    expect(nextEnabled(items, 2, 1)).toBe(0);
    expect(nextEnabled(items, 0, -1)).toBe(2);
  });

  it('should keep the menu inside the window', () => {
    const size = { width: 200, height: 300 };
    const viewport = { width: 800, height: 600 };

    expect(menuPosition({ x: 100, y: 100 }, size, viewport)).toEqual({ x: 100, y: 100 });
    expect(menuPosition({ x: 790, y: 590 }, size, viewport)).toEqual({ x: 592, y: 292 });
  });
});
