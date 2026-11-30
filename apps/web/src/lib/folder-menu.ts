import type { MenuItem } from './menu';

export type FolderAction =
  'new' | 'copy' | 'paste' | 'duplicate' | 'rename' | 'share' | 'move' | 'delete';

type FolderMenuItem = MenuItem<FolderAction>;

const paste = (canPaste: boolean): FolderMenuItem => ({
  id: 'paste',
  label: 'folderMenu.paste',
  icon: 'clipboard',
  shortcut: 'Ctrl+V',
  disabled: !canPaste,
});

const rename: FolderMenuItem = {
  id: 'rename',
  label: 'folderMenu.rename',
  icon: 'pencil',
  shortcut: 'F2',
};
const share: FolderMenuItem = { id: 'share', label: 'folderMenu.share', icon: 'share' };
const remove: FolderMenuItem = {
  id: 'delete',
  label: 'folderMenu.delete',
  icon: 'trash',
  danger: true,
};

export function folderMenu(options: { canPaste: boolean; canMove: boolean }): FolderMenuItem[] {
  const move: FolderMenuItem = { id: 'move', label: 'folderMenu.move', icon: 'move' };
  return [
    { id: 'copy', label: 'folderMenu.copy', icon: 'copy', shortcut: 'Ctrl+C' },
    paste(options.canPaste),
    { id: 'duplicate', label: 'folderMenu.duplicate', icon: 'duplicate' },
    rename,
    share,
    ...(options.canMove ? [move] : []),
    remove,
  ];
}

export function projectMenu(options: { canPaste: boolean }): FolderMenuItem[] {
  return [
    { id: 'new', label: 'folderMenu.new', icon: 'plus' },
    paste(options.canPaste),
    rename,
    share,
    remove,
  ];
}
