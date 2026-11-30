# F-160: abrir SecretVault en Windows sin terminal

- Estado: Hecho (PR #90)

## Objetivo

Hoy, al abrir SecretVault en Windows aparece una terminal, y la aplicación sigue en marcha hasta cerrarla aunque se
cierre el navegador. Se busca que con doble clic en el ejecutable se abra el navegador sin ninguna ventana de
terminal, que la aplicación se pueda apagar de forma clara, que avise si no consigue arrancar y que la bóveda no
cambie.

## Alcance

Entra:

- **Modo escritorio** para el ejecutable de Windows: sin consola, abre el navegador, registros en archivo, avisos de
  arranque en una ventana de Windows y detección de que ya está en marcha.
- Apagado **automático** unos minutos después de cerrar la última pestaña (recargar no apaga) y botón **«Apagar
  SecretVault»**, también con la bóveda bloqueada (ambas cosas las decidió la persona el 2026-11-30).
- Release: el `.exe` de Windows se compila sin consola y el CI lo comprueba.
- Documentación de instalación y uso.

No entra:

- Docker y el modo desarrollo (`bun run dev`): siguen igual, con el modo escritorio apagado.
- Mac y Linux: el modo escritorio queda apagado por defecto (no hay equipo para probarlo).
- Actualizar la aplicación de uso diario. Ver «Riesgos», punto 4: su lanzador `.cmd` define variables que, sin él,
  tendrán que pasar a un `.env`.
- Icono en la bandeja del sistema, autoarranque con Windows e instalador.

## Diseño

### Modo escritorio (`apps/api`)

- `ApiConfig.desktop: boolean`. Toma el valor de `SV_DESKTOP` (`true`/`false`). Por defecto es
  `Bun.isStandaloneExecutable && process.platform === 'win32'`. Ambos valores se inyectan en `loadConfig` para
  poder probarlo. `makeTestConfig` usa `false`. Se documenta en `.env.example`.
- Con `desktop` activo, al arrancar:
  1. **Carpeta de trabajo = carpeta del ejecutable** (`process.chdir(dirname(process.execPath))`), antes de
     `loadDotEnv` y `loadConfig`. Así `.env`, `data/` y `public/` se resuelven igual aunque se abra desde un
     acceso directo con otra carpeta de inicio.
  2. **Registros a archivo** `logs/secretvault.log`, junto al ejecutable, en vez de stdout (el logger ya acepta
     `write`). Rotación mínima: si al arrancar supera 5 MB, se renombra a `secretvault.log.1` (se pisa el anterior).
     El logger ya redacta los campos sensibles (ADR-0014). No se imprime el banner de `console.log`: sin consola
     no tiene destino y escribir en un stdout inválido puede fallar (hay que verificarlo, ver «Riesgos»).
  3. **Puerto ocupado:** si `Bun.serve` falla con `EADDRINUSE`, se consulta
     `http://127.0.0.1:<port>/api/health` (2 s de espera):
     - Responde `app: 'SecretVault'`: se abre el navegador en esa dirección y se sale con código 0. Abrir dos veces
       no duplica la aplicación.
     - Si no: aparece una ventana de aviso «El puerto N lo usa otro programa. Cambia `PORT` en el archivo `.env`
       junto a SecretVault.» y se sale con código 1.
  4. **Cualquier otro fallo de arranque** (base corrupta, migración que falla, `public/` ausente): se registra en el
     log y aparece una ventana de aviso con un mensaje corto y la ruta del log. Nunca incluye valores ni la
     contraseña (el arranque no los tiene).
  5. Tras escuchar, **se abre el navegador** en `http://localhost:<port>` (la misma URL que muestra hoy el
     banner).
- Piezas, todas en `apps/api/src/desktop/` (infraestructura de proceso, no dominio: nada en `core`):
  - `presence.ts`: `PresenceMonitor` con reloj inyectado: `beat()` y `shouldStop(now)`. Antes del primer latido
    el margen es de 5 min, para dar tiempo a que abra el navegador; después, **3 min** sin latidos. Se usan 3 y no
    2 porque Chrome limita a uno por minuto los temporizadores de las pestañas en segundo plano, y así se tolera
    un latido perdido.
  - `browser.ts`: `openBrowser(url)` con `Bun.spawn([...], { windowsHide: true })`. Primera opción:
    `rundll32 url.dll,FileProtocolHandler <url>`. Alternativa: `cmd /c start "" <url>`. Se elige la que **no
    abra ningún destello de ventana**, comprobándolo a mano. La URL se construye solo con `localhost` y el puerto
    numérico, nunca con texto externo.
  - `alert.ts`: `showStartupError(message)`. Primera opción: `powershell -NoProfile -NonInteractive -Command
"Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show($env:SV_ALERT_TEXT,
'SecretVault')"`, lanzado con `windowsHide: true` y el texto **en una variable de entorno**, nunca interpolado
    en el comando (evita inyección). Alternativa: `MessageBoxW` de `user32.dll` vía `bun:ffi`, solo si se
    comprueba que funciona en el ejecutable compilado. Si falla, el error queda solo en el log.
  - `startup.ts`: orquesta los pasos 1 a 5. Recibe `fetch`, `openBrowser` y `showStartupError` inyectados para
    probarlo.
- `index.ts`: el cierre actual (`shutdown()`) se convierte en `stopServer(reason)` reutilizable: limpia el
  `sessionStore`, cierra el contenedor (checkpoint WAL), `server.stop(true)` y `process.exit(0)`. Se invoca desde
  SIGINT/SIGTERM, desde el apagado por inactividad (comprobado cada 30 s, en el mismo intervalo que el barrido de
  sesiones u otro aparte) y desde la ruta de apagado. Log `server.stopping` con `reason`:
  `signal | idle | button`.

### Rutas (`apps/api/src/routes/app.routes.ts`, montadas en `/api/app`)

Solo se registran si `config.desktop` está activo. Si no, responden 404 como cualquier ruta inexistente.

| Ruta                     | Respuesta | Qué hace                                                                                                     |
| ------------------------ | --------- | ------------------------------------------------------------------------------------------------------------ |
| `POST /api/app/presence` | `204`     | `presence.beat()`. **No toca la sesión** (no pasa por `requireUnlocked` ni llama a `sessionStore.touch`)     |
| `POST /api/app/shutdown` | `202`     | Responde y, tras unos 200 ms (para que la respuesta salga), llama a `stopServer('button')`, inyectado al app |

- Ambas son **públicas** (sin sesión), por decisión de la persona: se puede apagar con la bóveda bloqueada. Siguen
  bajo `hostGuard` y `originGuard`. Hay que **confirmar en el código** que `originGuard` rechaza un `POST` con
  `Origin` ajeno y qué hace sin `Origin`. Se añaden a `ROUTE_MANIFEST` y `PUBLIC_ROUTES` con un comentario del
  porqué. El test del manifiesto construye el app con `desktop: true` para que existan.
- Por qué es aceptable: el apagado solo lo puede pedir este equipo, y una página web ajena queda bloqueada por
  `originGuard` (CSRF). Un programa local podría pedirlo, pero ya puede cerrar el proceso hoy. No expone datos: la
  bóveda se bloquea al apagarse (las claves solo viven en RAM).
- El latido **no** mantiene viva la sesión. Si lo hiciera, una pestaña abierta impediría para siempre el bloqueo
  automático. Esto se cubre con un test explícito.
- `GET /api/health` añade `desktop: boolean`, para que la interfaz sepa si mostrar el botón y enviar latidos. Se
  actualiza el DTO en `packages/shared/src/dto.ts`.

### Interfaz (`apps/web`)

- `lib/desktop-presence.ts`: si `health.desktop` está activo, envía `POST /api/app/presence` al cargar, cada 30 s
  y al volver la pestaña a primer plano (`visibilitychange`). Usa el cliente de `lib/api.ts`.
- Si un latido falla por red después de haber funcionado, se muestra una pantalla completa: «SecretVault está
  apagada. Ábrela de nuevo desde su icono; puedes cerrar esta pestaña.» Sirve también para las otras pestañas
  cuando una pulsa «Apagar» y para la pestaña que el navegador durmió.
- Botón **«Apagar SecretVault»** en `UnlockView.vue` y en el menú de `TopBar.vue`, solo en modo escritorio. Un
  clic apaga directamente, sin ventana de confirmación (nada de avisos que tapen; un clic por error solo obliga a
  abrirla otra vez), y la pantalla pasa a «SecretVault se apagó». Textos en `i18n/es` y `i18n/en`.

### Release y documentación

- `.github/workflows/release.yml`: añadir `--windows-hide-console` **solo** en el objetivo `windows-x64`. Según
  la documentación de Bun, es la única opción `--windows-*` que funciona al compilar desde otro sistema. Se añade
  un paso de verificación: un script corto (`scripts/check-pe-subsystem.sh` o en Bun) que lee la cabecera PE del
  `.exe` (offset `0x3C` → `e_lfanew`; subsystem en `e_lfanew + 0x5C`) y **falla si no vale 2** (GUI). Así el
  release no puede salir con consola sin que nadie lo note.
- README e instrucciones del paquete: doble clic en `secretvault.exe`; la configuración (puerto, carpeta de datos)
  va en `.env` junto al ejecutable; registros en `logs/`; cómo apagar. `.env.example`: `SV_DESKTOP`.
- ADR-0016 (corto): modo escritorio en Windows. Recoge las rutas públicas de presencia y apagado y por qué no
  prolongan la sesión.
- `FEATURES.md` (F-160 → En revisión), `CHANGELOG.md` `[Unreleased]` y `HANDOFF.md` (cerrar F-160 en «Lo
  siguiente» y anotar el `.env` necesario para actualizar la aplicación diaria).

### Commits previstos (un PR, rama `feature/f-160-desktop-mode`)

1. `feat(api): add desktop mode with file logs and startup alerts`: config, `chdir`, log a archivo, puerto
   ocupado / ya en marcha, aviso de error, abrir navegador. Con sus tests.
2. `feat(api): shut down when the last tab closes or on request`: presencia, rutas, `health.desktop`, interfaz
   (latido, botón, pantalla «apagada»), manifiesto. Con sus tests.
3. `build(release): hide the console in the windows binary`: flag y verificación PE en el workflow, más la
   documentación y el ADR.

Si el diff pasa de unas 400 líneas sin contar las pruebas, se mantiene igual: es un solo comportamiento y partirlo
dejaría una parte inútil sola.

## Cómo sabremos que funciona

Criterios de aceptación (Windows, ejecutable compilado con la flag, en una carpeta de prueba con
`SV_DATA_DIR` temporal, `PORT` ≥ 3500 libre y `SV_UPDATE_CHECK=false` en su `.env`):

1. **Dado** el ejecutable, **cuando** se hace doble clic, **entonces** se abre el navegador en SecretVault y no
   aparece ninguna ventana de terminal, ni un instante.
2. **Dado** que ya está en marcha, **cuando** se hace doble clic otra vez, **entonces** se abre otra pestaña en la
   misma instancia y no queda un segundo proceso (`Get-Process secretvault`).
3. **Dado** el puerto ocupado por otro programa, **cuando** se abre, **entonces** aparece una ventana de aviso que
   lo explica y el proceso termina. Dado un `public/` ausente, aviso con la ruta del log.
4. **Dada** la aplicación abierta en una pestaña, **cuando** se recarga varias veces, **entonces** sigue en marcha.
   **Cuando** se cierra la última pestaña, **entonces** el proceso termina en unos 3 a 4 minutos.
5. **Cuando** se pulsa «Apagar SecretVault» (bloqueada y desbloqueada), **entonces** el proceso termina, la
   pestaña muestra «se apagó» y las otras pestañas muestran «está apagada» en su siguiente latido.
6. **Dada** una bóveda con datos de prueba, **tras** apagar y volver a abrir, **entonces** desbloquea con la misma
   contraseña y los datos son los mismos. El bloqueo automático sigue ocurriendo a su hora aunque haya una pestaña
   abierta enviando latidos.
7. `bun run dev` y `docker compose` se comportan igual que antes: sin rutas `/api/app/*` (404) y sin botón.

Pruebas automáticas:

- `presence.spec.ts` con reloj falso: margen inicial, margen tras un latido y reinicio con cada latido.
- `config.spec.ts`: valor por defecto de `desktop` según la plataforma y si es ejecutable compilado, y
  `SV_DESKTOP` lo fuerza en ambos sentidos.
- `startup.spec.ts` con dependencias inyectadas: puerto ocupado por SecretVault → abre el navegador y sale con 0;
  ocupado por otro → aviso y sale con 1; otro error → aviso con la ruta del log.
- API (`app.request()`): rutas 404 sin modo escritorio; `presence` 204 sin cookie; `shutdown` llama al
  `stopServer` inyectado; ambas 403 con `Origin` ajeno. Hay que **comprobar que el test muerde**: falla si se
  quita el guard. Una sesión **expira a su hora** aunque reciba latidos.
- Manifiesto y lista de rutas públicas actualizados (`protected-routes.spec.ts`).
- Script de verificación PE: probado con un `.exe` con consola (falla) y otro sin consola (pasa).
- Recorrido con Playwright `--headed` de los criterios 4 y 5, sobre el ejecutable compilado. Los criterios 1 a 3
  se comprueban a mano en Windows (Playwright no ve ventanas de consola) y se describe el resultado en el PR.

Es un **cambio delicado** (rutas públicas nuevas y ciclo de vida del proceso): skill `owasp-security-review` y
revisión de `secrets_planning` antes de fusionar en `develop`.

## Riesgos y preguntas abiertas

1. **La flag desde Linux:** la documentación de Bun dice que `hideConsole` es la excepción que se puede usar al
   compilar desde otro sistema, pero se deduce de una frase. **Primer paso del trabajo:** compilar en WSL con
   `--target bun-windows-x64 --windows-hide-console` y comprobar el subsystem PE y el doble clic. Si no funcionara:
   compilar solo el objetivo Windows en un job `windows-latest` del mismo workflow (recomendado) antes que
   parchear el byte del PE a mano. Si hubiera que cambiar de enfoque, se avisa a `secrets_planning`.
2. **Escribir en stdout sin consola** podría lanzar un error en un proceso GUI. Por eso, en modo escritorio, todo va
   al archivo de log y no hay `console.log`. Hay que revisar que ningún otro punto escriba en stdout o stderr
   (por ejemplo `request-log.ts`).
3. **Ventana de aviso:** si PowerShell tarda demasiado o lo bloquea una política del equipo, el aviso podría no
   verse. Queda el log. Se acepta; la alternativa `bun:ffi` solo si se verifica en el ejecutable compilado.
4. **Aplicación diaria:** su `.cmd` fija puerto 3410 y la carpeta `datos/`. Al actualizarla con esta versión (otro
   encargo, con la confirmación de copia de seguridad de HANDOFF), esos valores tienen que estar en un `.env` junto
   al ejecutable, o se usarían `data/` y el puerto 3000. Se deja anotado en `HANDOFF.md`.
5. **Pestañas dormidas:** un navegador puede dormir una pestaña horas (Edge lo hace por defecto tras un tiempo).
   La aplicación se apagará y, al volver, la pestaña mostrará «está apagada». La persona lo aceptó; para entonces
   la bóveda ya estaría bloqueada.
6. **Antivirus / SmartScreen:** un ejecutable GUI sin firmar puede despertar más sospechas que uno de consola. No se
   firma en este cambio; si aparece, se anota en `ISSUES.md`.
