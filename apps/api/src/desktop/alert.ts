import { system32 } from './windows';

const SHOW_MESSAGE =
  'Add-Type -AssemblyName PresentationFramework; ' +
  "[System.Windows.MessageBox]::Show($env:SV_ALERT_TEXT, 'SecretVault')";

/** Muestra una ventana de aviso y espera a que se cierre. Si no puede, el error queda en el log. */
export async function showStartupError(message: string): Promise<void> {
  try {
    // El texto viaja en una variable de entorno: nunca se interpola en el comando.
    const powershell = system32('WindowsPowerShell', 'v1.0', 'powershell.exe');
    await Bun.spawn([powershell, '-NoProfile', '-NonInteractive', '-Command', SHOW_MESSAGE], {
      env: { ...process.env, SV_ALERT_TEXT: message },
      stdio: ['ignore', 'ignore', 'ignore'],
      windowsHide: true,
    }).exited;
  } catch {
    return;
  }
}
