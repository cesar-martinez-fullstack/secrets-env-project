# Traspaso: estado actual

Última actualización: 2026-12-24. Es una foto: **comprueba Git y GitHub antes de actuar** y corrige este archivo
cuando deje de ser cierto. Cómo se reparten el trabajo los agentes: [AGENTS.md](AGENTS.md).

## Estado

| Tema             | Situación                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| Última versión   | **0.8.0** publicada (paquetes, `SHA256SUMS.txt` e imagen en GHCR)                                      |
| Verificación     | Paquete de Windows publicado: sin consola, y actualización de datos de prueba desde la 0.7.0, correcta |
| `develop`        | Al día con `main`                                                                                      |
| Esquema de datos | Versión 8. Sin cambios de esquema ni de formato cifrado desde la 0.5.0                                 |
| Pruebas          | 937 pasan, 130 de seguridad; lint sin errores y 26 avisos                                              |
| Decisiones       | ADR-0001 a ADR-0017 en [adr/](adr/README.md)                                                           |

## Lo siguiente, en orden

1. **Actualizar la aplicación de uso diario** (`Escritorio/SecretVault`) a la 0.8.0, que es la que corrige la sesión
   (ADR-0017). Solo se reemplaza `app/` con el paquete publicado; antes la persona confirma que descargó una copia de
   seguridad guardada fuera de esa carpeta y que cerró la aplicación. No se lee ni se toca `datos/` ni `.env`.
   Hasta entonces sigue la 0.7.0: perfil de navegador aparte, `http://127.0.0.1:3410` y «Apagar SecretVault» al terminar.
2. **Correcciones pendientes de la auditoría local del 2026-11-30** (B-02, B-03, B-05 a B-10 e informativos): las
   planifica `secrets_planning`.
3. Icono propio dentro del `.exe` (hoy solo el acceso directo lo tiene) y adaptar los scripts de `test/loadtest-suite`
   a la cabecera de sesión.
4. **Dependabot.** El PR #106 (grupo de herramientas de desarrollo, 14 actualizaciones) solo falla la comprobación de
   commits: su título mide 74 caracteres y el límite es 72. El grupo ya se llama `tooling` en `develop`, pero
   Dependabot lee su configuración de `main`: tras la próxima versión lo recreará con un título válido. El #103
   (Hono 5) sigue abierto a propósito: su migración tendrá plan propio.

## Pendientes sin planificar

Detalle en [ISSUES.md](ISSUES.md), [FEATURES.md](FEATURES.md) y [TODO.md](TODO.md) (este último y algunas
entradas antiguas de deuda pueden estar atrasados).

- Interfaz: ISS-040 (la barra desborda a 390 px), ISS-024 (dos botones para limpiar el buscador), ISS-035
  (auditoría y validaciones en español con la interfaz en inglés).
- Rendimiento y seguridad: ISS-032, ISS-033, ISS-034 y el límite conocido ISS-039.
- Bóvedas múltiples (F-100 a F-103).
- Mac y Linux: paquetes publicados pero sin probar. La prueba con otra persona en Mac está aplazada.
- La persona aún puede reportar si el navegador autocompleta la frase de paso (ISS-046) o el campo Valor de la
  creación rápida: no se pudo reproducir.
- La restauración de una copia se probó con la 0.4.0 y no se ha repetido.
- Crear un proyecto todavía abre una ventana; se ofreció hacerlo en la barra lateral y no hay respuesta.

## Decisiones recientes y su porqué

- En la interfaz «ambiente» se llama **carpeta**; el código, el API y el JSON exportado conservan `environment`.
- **No hay carpetas dentro de carpetas:** varias carpetas por proyecto bastan.
- Una bóveda nueva tiene el proyecto `General` y **ninguna carpeta**.
- La sesión tiene **dos partes** (cookie y prueba por origen en `X-SecretVault-Session`) y solo hay **una activa**
  (ADR-0017). Quien use el API sin la interfaz debe enviar la cabecera.
- Importar variables **sin valor** es opcional y está desmarcado; un valor vacío nunca reemplaza a uno existente.
- Los campos de secretos usan `autocomplete="new-password"` para que el navegador no ponga contraseñas guardadas.
- El alta rápida confirma en el propio botón y el selector de color no muestra textos: **nada de avisos que tapen
  campos ni elementos que muevan la pantalla**; molestan a quien la usa.
- Copiar una carpeta descifra y vuelve a cifrar en el servidor (cada blob va ligado a su carpeta), en una
  transacción. Nunca se reemplaza una carpeta: el nombre repetido recibe «(copia)».

## Preferencias de la persona

- Se le escribe en **español**, claro y sin jerga innecesaria. Informes cortos que digan qué le toca hacer.
- No usar la palabra «rebanada» en respuestas ni PR: decir funcionalidad, cambio o el ID.
- Cada PR con un cambio visible lo anota en `[Unreleased]` del `CHANGELOG.md` (en inglés).
- Quiere ver las pruebas en un **navegador visible** (Playwright CLI, `--headed`), recorriendo lo que haría una
  persona, con teclado y ratón reales.
- Anota fallos mientras usa la aplicación y los envía por tandas, a menudo con capturas.
- Poca supervisión: ver [AGENTS.md](AGENTS.md#autonomía). Los agentes fusionan en `develop` con el CI en verde;
  **publicar solo cuando la persona lo pida.**

## Carpetas

Rutas relativas al Escritorio del equipo (Windows).

| Carpeta            | Qué es                                                                                                                                                                                 |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `secretos_project` | **Aquí se trabaja**: todos los chats, en el código actual                                                                                                                              |
| `SecretVault`      | **Aplicación de uso diario**, puerto 3410, con acceso directo en el Escritorio. `datos/` es la bóveda real. Al actualizar solo se reemplaza `app/`; el `.env` está en la carpeta padre |

El 2026-11-30 la persona pidió dejar solo la última versión. Las instalaciones anteriores y de prueba (`v0.5.0`,
`v0.4.0`, `correcciones`, `mejoras`), la carpeta `prueba-secretos` y el worktree `sv-work` se enviaron a la
Papelera. Los elementos de Docker no se revisaron porque Docker estaba apagado.

- En `secretos_project` hay un `data/` local de la primera época y `docs/local/` con archivos privados. Git los
  ignora. **No leerlos ni borrarlos.** Ojo: `bun run dev` usa ese `data/` y la versión actual **migraría** lo que
  contenga; para probar, definir siempre `SV_DATA_DIR` en una carpeta temporal.
- La rama local `test/loadtest-suite` guarda pruebas de carga y notas **que no están en GitHub**; sus scripts del API
  necesitarán la cabecera de sesión (ADR-0017) cuando se retomen. No borrarla ni
  subirla sin que la persona lo pida.
- Si hay cambios sin commit antes de cambiar de rama, son trabajo de alguien: revisarlos, no descartarlos.
- **Nunca leer** `datos/`, `data/`, `.env` ni bases de datos, ni detener o borrar la aplicación diaria sin permiso.
- No tocar el contenedor `secretvault` ni el volumen `secretos_project_secretvault-data`. Quedan contenedores,
  volúmenes e imágenes de pruebas (nombres que empiezan por `svprueba`, `svensayo`, `svdatos`, `svrestaura`,
  `svviejo`, `svupdtest` o `svtest`): revisarlos con la persona antes de borrar nada.
- El ejecutable de Windows abre el navegador al arrancar: probarlo siempre con datos desechables.
- El puerto 3000 lo usa otro proyecto. Para instancias desechables usar 3500 o superior, comprobando que esté
  libre, con `SV_DATA_DIR` en una carpeta temporal y `SV_UPDATE_CHECK=false`. Para dos bóvedas a la vez, dos
  instancias en puertos distintos: cada origen guarda su propia prueba de sesión. Al detener un proceso, comprobar antes que sea el propio.

## Git, GitHub y trampas conocidas

Flujo en [GIT_WORKFLOW.md](GIT_WORKFLOW.md).

- La cuenta de Git correcta está en WSL (la de Windows es de otro repositorio): commits, push y `gh` van por
  `wsl.exe`. Con comandos largos, escribir un script y ejecutarlo; desde Git Bash:
  `MSYS_NO_PATHCONV=1 wsl.exe bash /mnt/c/.../script.sh`.
- Los hooks de Husky necesitan Bun. En WSL usar **el Bun de Linux**: `export PATH="$HOME/.bun/bin:$PATH"` al
  principio del script. Ejecutar el Bun de Windows desde WSL puede fallar con `Exec format error`.
- El `gh` de WSL es antiguo: para crear PR y consultar CI usar `gh api` (REST), con el cuerpo en un JSON.
- Dependabot lee `.github/dependabot.yml` de `main` (la rama por defecto): un cambio hecho en `develop` solo vale tras
  la siguiente versión. Rebasa solo cuando hay conflicto; `@dependabot rebase` puede quedar sin respuesta. Para repetir
  el CI de un PR sin conflicto sobre el `develop` actual: `PUT /repos/<repo>/pulls/<n>/update-branch` con
  `expected_head_sha` (mezcla `develop` en su rama).
- El hook `guard-dangerous-commands` bloquea `rm -rf`, borrar volúmenes, forzar un push y comandos que nombren
  `secrets.db`. Salta también si en un mismo comando van la opción `-f` de otro programa (`rm`, `gh api`) y una subida con Git: ejecutarlos por separado.
  **No se esquivan los hooks**; si algo legítimo está vetado, lo ejecuta la persona.
- `detect-secrets` bloquea contraseñas escritas en archivos: en las pruebas se generan al azar. Si se generan con
  `openssl` en Windows, quitar también `\r`. Borrarlas al terminar.
- En Git Bash las barras invertidas se pierden en algunos heredoc: para scripts que las usen, escribir el archivo.
- `GET /api/secrets` admite como máximo `limit=200`.

## Cómo se prueba y se publica

- Antes de dar algo por terminado: `bun test`, `bun run typecheck`, `bun run lint:check` (sin avisos nuevos sin
  justificar), `bun run format:check`; según el cambio, `bun run test:security`, `bun audit` y
  `bun run build:web`. Estrategia: [TESTING.md](TESTING.md).
- Verificación en navegador sobre el código construido, con datos desechables. Una captura tomada en plena
  animación engaña: esperar antes de concluir.
- Probar una versión sin tocar la diaria: `bun build --compile ./apps/api/src/index.ts --outfile <carpeta>` más
  `apps/api/public`. El ejecutable en marcha queda bloqueado en Windows; un cambio solo de interfaz se puede copiar
  a `public/` sin reiniciar.
- Releases: skill `cut-release`. La versión está en el `package.json` raíz **y** en `apps/api/src/version.ts` (un
  test lo comprueba). El tag dispara `.github/workflows/release.yml`.
