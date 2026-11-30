/**
 * SecretVault API — punto de entrada: carga la configuración y arranca en modo escritorio
 * (ejecutable de Windows) o en modo consola.
 */
import { dirname } from 'node:path';
import { currentRuntime, dotEnvLevels, isDesktopMode, loadConfig, loadDotEnv } from './config';
import { runDesktop } from './desktop/run';
import { startServer } from './server';

// Un acceso directo puede arrancar en otra carpeta: `.env`, `data/` y `public/` van junto al ejecutable.
const runtime = currentRuntime();
const desktop = isDesktopMode(Bun.env, runtime);
if (runtime.standalone && desktop) process.chdir(dirname(process.execPath));

// Carga explícita de .env (multiplataforma; precedencia: entorno real > .env).
const envFile = loadDotEnv(Bun.env, dotEnvLevels(desktop));
const config = loadConfig();

if (config.desktop) {
  await runDesktop(config);
} else {
  const container = await startServer(config);
  const { idleMinutes } = await container.sessionSecurityService.currentLimits();
  console.log(`
  ╔══════════════════════════════════════════════════╗
  ║  🔐 SecretVault — gestor local de secretos       ║
  ╠══════════════════════════════════════════════════╣
  ║  API + UI     →  http://localhost:${String(config.port).padEnd(10)}║
  ║  Base de datos →  ${config.dataDir.padEnd(38)}║
  ║  .env cargado →  ${(envFile ?? 'no encontrado (usando defaults)').padEnd(38)}║
  ║  PBKDF2       →  ${config.iterations} iteraciones (SHA-256)     ║
  ║  Auto-lock    →  ${idleMinutes} min de inactividad           ║
  ║  Cifrado      →  AES-256-GCM (claves solo en RAM)║
  ╚══════════════════════════════════════════════════╝
`);
}
