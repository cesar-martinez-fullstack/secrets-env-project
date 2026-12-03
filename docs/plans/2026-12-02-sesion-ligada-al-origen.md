# Sesión ligada al origen de la aplicación

- Estado: Hecho (PR #94)
- Ejecuta: `secrets_code_exec` (esfuerzo alto). Es un cambio delicado: `secrets_planning` lo revisa antes de fusionar.
- Rama: `security/session-origin-binding`. Versión prevista: 0.8.0 (cambia el comportamiento de la sesión; no cambia
  el formato de datos).

## Objetivo

Hoy la sesión es solo la cookie `sv_session`. Los navegadores no separan las cookies por puerto: con la bóveda
abierta, cualquier otro servidor de `localhost` o `127.0.0.1` que se visite (otro proyecto en desarrollo, una
herramienta local) recibe esa cookie. Con ella se leen todos los secretos sin la contraseña. Además, bloquear, cambiar
la contraseña o recuperar el acceso no cierran las demás sesiones, así que una sesión filtrada sobrevive hasta su
duración máxima.

Se busca que **la cookie sola no sirva para nada** y que **bloquear, cambiar la contraseña o recuperar el acceso
cierren todas las sesiones**. Corresponde a los hallazgos A-01, M-01 y B-01 de la auditoría local del 2026-11-30
(`docs/SECURITY_AUDIT-2026-11-30.md`, ignorado por Git).

## Alcance

Entra:

1. **Prueba de sesión por origen.** Además de la cookie, cada petición protegida lleva una cabecera con un segundo
   secreto que la interfaz guarda en `localStorage`, ligado al origen exacto (esquema, host **y puerto**).
2. **Una sola sesión activa.** Desbloquear reemplaza la anterior. Bloquear, cambiar la contraseña o recuperar el
   acceso cierran todas.
3. **El modo escritorio abre `http://127.0.0.1:<puerto>`** en vez de `localhost`, donde otro proceso podría escuchar
   en `[::1]` con el mismo puerto.

No entra (queda para otros planes): B-06 (comprobar que la instancia en marcha es la propia: frente a un proceso del
mismo usuario no aporta, porque ese proceso puede leer cualquier archivo de la aplicación), B-02, B-03, B-07, B-10,
la cadena de publicación y la imagen Docker. Tampoco se cambia el formato cifrado ni el esquema.

## Diseño

### Credencial de dos partes

- `VaultSession` (`packages/core/src/domain/entities.ts`) añade `proof: string`. `InMemorySessionStore.create`
  genera `sessionId` y `proof`, cada uno con `crypto.randomToken(32)`. El `proof` solo vive en RAM, como la clave.
  Actualizar el JSDoc del puerto `SessionStore`.
- Cabecera **`X-SecretVault-Session`**, constante en `packages/shared/src/constants.ts` (la usan el API y la web).
- `setup`, `unlock`, `recover` y `change-password` devuelven `sessionProof` en su DTO (`packages/shared/src/dto.ts`)
  además de fijar la cookie. Nunca se registra en logs ni en auditoría (ADR-0014: añadir `proof` al patrón
  `SENSITIVE_FIELD` del logger como segunda barrera).
- `requireUnlocked` (`apps/api/src/middleware/auth.ts`): busca la sesión por la cookie y **después** compara la
  cabecera con `session.proof` en **tiempo constante**: `timingSafeEqual` de `node:crypto` sobre un SHA-256 de
  ambos valores, para que la longitud no importe. Si falta la cabecera o no coincide: `VaultLockedError` (401), sin
  tocar la sesión (no renueva la caducidad) y sin pistas en el mensaje sobre qué parte falló. Extraer la comparación
  a una función pura (`hasValidProof`) con su prueba unitaria.
- `GET /api/vault/status`: `unlocked` es `true` solo con cookie **y** prueba válidas. Reutilizar `hasValidProof`.
- Por qué se mantiene la cookie: es `HttpOnly` y el navegador la guarda cifrada en disco. Con las dos partes, quien
  lea solo el `localStorage` del disco no tiene la sesión, y quien reciba solo la cookie en otro puerto tampoco.
  Además, una petición de otra web con una cabecera propia exige un preflight CORS que el servidor no autoriza.
- Por qué `localStorage` y no `sessionStorage`: `sessionStorage` es por pestaña; con una sola sesión activa, abrir una
  segunda pestaña obligaría a desbloquear y cerraría la primera. `localStorage` es por origen (con el puerto) y lo
  comparten las pestañas. El valor que queda en disco no sirve sin la cookie y muere con la sesión (RAM, apagado,
  bloqueo o caducidad).

### Una sola sesión activa (`packages/core/src/usecases/vault-service.ts`)

- `openSession` llama a `sessions.clear()` antes de crear la sesión nueva. Cubre `setup`, `unlock` y `recover`.
- `lock(sessionId)`: si la sesión existe, `sessions.clear()` y auditoría como hoy. Sin cookie válida no hace nada
  (sigue siendo idempotente y pública).
- `changeMasterPassword` devuelve una sesión **nueva** tras guardar: cierra todas y abre otra con la misma DEK. La
  clave en RAM de las sesiones cerradas se borra (`zeroKey`). Cuidado: la sesión nueva necesita su **propia copia** de
  la DEK antes de `clear()`, porque `clear()` pone a cero el arreglo de las anteriores. La ruta fija la cookie nueva y
  devuelve `sessionProof`.
- Pruebas en `vault-service.spec.ts`: un segundo `unlock` invalida el primero; `lock` cierra todas;
  `changeMasterPassword` invalida las demás y la nueva descifra; `recover` cierra todas. Más una prueba de que la DEK
  de la sesión nueva no queda a cero.

### Interfaz (`apps/web`)

- `lib/api.ts`: `send` y `requestFile` añaden la cabecera con el valor leído de `localStorage`
  (`sv:session-proof`) **en cada petición**, sin guardarlo en una variable del módulo: así, desbloquear en una pestaña
  sirve en las demás. Funciones pequeñas `saveSessionProof` y `clearSessionProof` en `lib/session-proof.ts`.
- Se guarda al desbloquear, crear la bóveda, recuperar y cambiar la contraseña (store `vault.ts`). Se borra al
  bloquear y al recibir `VAULT_LOCKED`.
- **Exportación:** `ExportMenu.vue` usa hoy `window.location.assign`, que no puede llevar la cabecera. Pasa a `fetch`
  con `requestFile` y `saveBlob` (`lib/download.ts`), como ya hace la copia de seguridad. El nombre del archivo sale de
  `Content-Disposition`; revisar que la expresión de `requestFile` acepta los nombres de exportación y que el valor
  por defecto no sea `secretvault-backup.db` para una exportación.
- El logo (`/api/settings/logo`) es público y no cambia.

### Modo escritorio

- `apps/api/src/desktop/startup.ts`: `appUrl` devuelve `http://127.0.0.1:<puerto>`. Actualizar el banner de consola
  de `index.ts`, el README y las pruebas.

### Documentación

- **ADR-0017** (corto): sesión de dos partes (cookie y prueba por origen) y una sola sesión activa. Recoge por qué no
  `sessionStorage` ni solo cabecera, y que los clientes que usen el API con `curl` necesitan la cabecera.
- `docs/SECURITY.md`: modelo de sesión actualizado y nota de que la sesión es exclusiva (desbloquear en otro navegador
  cierra la del primero).
- `CHANGELOG.md` `[Unreleased]`, sección **Security**, en términos generales: «A session cookie alone no longer grants
  access: requests must also carry a per-origin session proof. Locking, changing the master password or recovering
  access now ends every open session. The desktop app opens 127.0.0.1.» Sin pasos para reproducir el ataque.
- `docs/HANDOFF.md`: la nota de usar `127.0.0.1` y `localhost` para tener dos bóvedas a la vez sigue valiendo (son
  hosts distintos), pero cada una tendrá su propia prueba de sesión.
- Al terminar, en el informe local de la auditoría, marcar A-01, M-01 y B-01 como corregidos con la evidencia de la
  repetición (sin subirlo).

### Commits (un PR)

1. `feat(api): require a per-origin proof alongside the session cookie`: entidad, store, middleware, `status`, DTO,
   interfaz (cabecera, guardado, exportación por `fetch`) y pruebas. Va junto porque, separado, la interfaz quedaría
   rota.
2. `feat(core): keep a single active vault session`: `openSession`, `lock`, `changeMasterPassword`, ruta y pruebas.
3. `feat(api): open the desktop app on 127.0.0.1`, con ADR-0017, `SECURITY.md`, README, CHANGELOG y HANDOFF.

## Cómo sabremos que funciona

Criterios (dado / cuando / entonces):

1. **Dada** la bóveda abierta, **cuando** se envía una petición protegida solo con la cookie (sin la cabecera, con una
   cabecera vacía, con la de otra sesión o con una inventada), **entonces** responde 401 y la sesión no se renueva.
2. **Dada** la bóveda abierta en `127.0.0.1:<puerto>`, **cuando** se visita en el mismo navegador otro servidor de
   `127.0.0.1` o `localhost` en otro puerto, **entonces** lo que ese servidor recibe no sirve: repetir los scripts 18
   y 19 de `docs/local/audit-2026-11-30/` y obtener 401 con lo capturado.
3. **Dadas** dos sesiones (dos navegadores o dos clientes), **cuando** una desbloquea, bloquea, cambia la contraseña o
   recupera el acceso, **entonces** la otra recibe 401.
4. **Dada** la bóveda abierta en una pestaña, **cuando** se abre otra pestaña de la misma dirección, **entonces**
   entra sin desbloquear. **Cuando** se bloquea en una, **entonces** la otra pasa a bloqueada en su siguiente acción.
5. La exportación en los 5 formatos, la copia de seguridad, el paquete compartido, la importación y el logo funcionan
   igual que antes, también en modo desarrollo (Vite en `:5173` con su proxy).
6. El ejecutable abre `http://127.0.0.1:<puerto>`, y una segunda apertura sigue llevando a la instancia en marcha.

Pruebas automáticas:

- `protected-routes.spec.ts`: además de «sin cookie → 401», cada ruta protegida del manifiesto con **cookie válida y
  sin cabecera → 401**. Comprobar que la prueba **muerde**: quitando la comparación en `requireUnlocked`, falla.
- Integración: cabecera de otra sesión → 401; cabecera sin cookie → 401; `status` con cookie y sin cabecera →
  `unlocked: false`; `change-password` devuelve una prueba nueva y la anterior deja de valer.
- Unitarias: `hasValidProof` (igual, distinta, longitudes distintas, vacía, ausente); `session-proof.ts` y
  `api.ts` (la cabecera se lee en cada petición y se borra con `VAULT_LOCKED`).
- `vault-service.spec.ts`: lo descrito en «Una sola sesión activa».
- El logger redacta un campo `sessionProof`.
- Recorrido con Playwright `--headed` (Vite y ejecutable compilado, datos desechables, puerto desde 3500): criterios 2
  a 6. Revisar la consola del navegador.
- `bun test`, `typecheck`, `lint:check` (sin avisos nuevos), `format:check`, `test:security`, `build:web` y
  `bun audit`. Skill `owasp-security-review` con el resultado en el PR.

## Riesgos y preguntas abiertas

1. **Clientes del API fuera de la interfaz** (pruebas de carga de la rama local `test/loadtest-suite`, scripts propios
   con `curl`) dejarán de funcionar sin la cabecera. Se documenta en el ADR y el README. La rama local se adapta cuando
   se retome.
2. **XSS:** un script inyectado en la página podría leer la prueba de `localStorage`, aunque también podría hacer
   peticiones directamente. La defensa sigue siendo la CSP estricta (`script-src 'self'`); este cambio no la debilita.
3. **Exclusividad:** desbloquear en un segundo navegador cierra la sesión del primero. Para una aplicación de una sola
   persona se considera correcto y se anota en `SECURITY.md`.
4. **Ocupar `127.0.0.1:<puerto>`:** comprobar en Windows, con un script pequeño, si otro proceso del mismo usuario
   puede escuchar en `127.0.0.1` con el mismo puerto mientras la aplicación está en marcha (por ejemplo con
   `SO_REUSEADDR`). Si puede, anotarlo en el informe local y avisar a `secrets_planning`; no bloquea este cambio,
   porque la prueba de sesión ya no viaja a otro origen.
5. **Publicación:** al abrir el PR, el problema de la 0.7.0 queda descrito públicamente en términos generales. Se
   recomienda publicar la 0.8.0 poco después de fusionar. Lo decide la persona.
