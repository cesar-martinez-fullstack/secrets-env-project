/** Tipo propio: así no se aceptan textos, archivos ni filas de secretos arrastrados a la barra. */
export const FOLDER_DRAG_TYPE = 'application/x-secretvault-folder';

export type DropAction = 'move' | 'copy' | null;

export function dropAction(fromProject: number, toProject: number, copying: boolean): DropAction {
  if (copying) return 'copy';
  return fromProject === toProject ? null : 'move';
}
