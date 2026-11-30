import { system32 } from './windows';

/**
 * Abre la dirección en el navegador predeterminado. Hay que esperarla: Windows termina el
 * proceso hijo si SecretVault sale antes.
 */
export async function openBrowser(url: string): Promise<void> {
  try {
    // rundll32 no crea ventana propia; con `windowsHide` el navegador heredaría el estado oculto.
    await Bun.spawn([system32('rundll32.exe'), 'url.dll,FileProtocolHandler', url], {
      stdio: ['ignore', 'ignore', 'ignore'],
    }).exited;
  } catch {
    // El servidor ya atiende: la dirección se puede escribir a mano.
    return;
  }
}
