# Security — OWASP Top 10

SecretVault es una aplicación local de usuario único. El modelo de amenazas asume:

- El atacante puede **leer el disco** de la máquina (archivos de la bóveda, backups).
- El atacante **no** conoce la contraseña maestra.
- La red local es hostil (otro dispositivo puede alcanzar el puerto 3000).

Verificación automatizada: `bun run test:security` (OWASP + perímetro) + suite de integración.

**Uso previsto: solo este equipo.** La app escucha en `127.0.0.1`, Docker publica el puerto solo en
loopback, y el servidor rechaza cualquier `Host`/`Origin` ajeno (anti DNS-rebinding / CSRF).

| # OWASP                                | Riesgo                                       | Controles implementados                                                                                                                                                                                                                                                                                                                                                          | Verificado en                                                      |
| -------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **A01** Broken Access Control          | Acceso a secretos sin sesión                 | Toda ruta salvo allowlist explícita exige cookie `sv_session` ligada a una clave viva en RAM; escaneo estático que falla el build si se registra una ruta sin clasificar; token falsificado → 401                                                                                                                                                                                | `security/protected-routes.spec.ts`                                |
| **A02** Cryptographic Failures         | Secretos legibles en reposo / claves débiles | AES-256-GCM con AAD contextual por campo **y por fila** (ambiente+nombre: valor/nota/verificador no intercambiables ni movibles entre secretos); PBKDF2-SHA256 600k iteraciones por defecto (suelo duro 100k, clamp 100k–2M); máscara de longitud fija (no filtra tamaño); valores solo salen por `reveal` auditado; DB en disco sin texto plano (verificado byte a byte)        | `crypto-service.spec.ts`, `owasp.spec.ts A02`, `vault-app.spec.ts` |
| **A03** Injection                      | SQL/command injection vía nombres/valores    | Prepared statements en el 100% de las queries (bun:sqlite); nombres de variables validados por whitelist regex; parser `.env` no evalúa contenido; payloads hostiles se persisten cifrados y se devuelven intactos sin ejecutar nada                                                                                                                                             | `owasp.spec.ts A03`, `parse-env.spec.ts`                           |
| **A04** Insecure Design                | Fuerza bruta sobre la contraseña maestra     | Rate limit por IP: 10 unlock fallidos/5 min → 429 con `Retry-After`; 20 setup/10 min; 10 cambios/15 min; contraseña maestra mín. 10 caracteres; rotación exige la contraseña actual y re-encripta todo                                                                                                                                                                           | `owasp.spec.ts A04`, `rate-limiter.spec.ts`                        |
| **A05** Security Misconfiguration      | Fuga de internals, cacheo de datos sensibles | Errores 404/500 en JSON genérico sin stack traces; `Cache-Control: no-store` en TODO el API; sin `X-Powered-By`; cookie `HttpOnly` + `SameSite=Lax` (activable `Secure` tras HTTPS); path traversal bloqueado en el servidor estático                                                                                                                                            | `owasp.spec.ts A05`, `static.spec.ts`                              |
| **A06** Vulnerable Components          | Dependencias con CVEs                        | Superficie de dependencias mínima (hono es la única dependencia runtime del API); `bun audit` al actualizar dependencias (pendiente automatizar en CI)                                                                                                                                                                                                                           | —                                                                  |
| **A07** Identification & Auth Failures | Sesiones predecibles/reutilizables           | Token de sesión aleatorio de 32 bytes (base64url, 43 chars), único por sesión, opaco, sin estado en disco; expiración por inactividad (ventana deslizante) con barrido cada 30s; lock destruye la clave y limpia la cookie; rotación de clave en RAM sin renovar token                                                                                                           | `session-store.spec.ts`, `owasp.spec.ts A07`                       |
| **A08** Software & Data Integrity      | Tampering de blobs cifrados                  | GCM auth tag detecta cualquier bit alterado; el AAD (ambiente+nombre) impide recolocar blobs entre campos **y entre filas** (test `perimeter.spec.ts`); migraciones transaccionales con `CHECK`/FK y `quick_check` al abrir; rotación de contraseña e importación atómicas (`UnitOfWork`); verificador de contraseña compara texto plano conocido además de la autenticación GCM | `crypto-service.spec.ts`                                           |
| **A09** Logging & Monitoring Failures  | Accesos sin rastro                           | Auditoría local inmutable (append-only con poda): setup/unlock/**unlock_failed**/lock/rotación/CRUD/**reveal**/**export** con timestamp; los mensajes de auditoría nunca contienen valores                                                                                                                                                                                       | `owasp.spec.ts A09`                                                |
| **A10** SSRF                           | —                                            | Una única petición saliente, solo al pulsar «Comprobar actualizaciones»: URL fija en el código (nunca del usuario), sin cookies ni datos de la bóveda, timeout, sin redirecciones, tope de tamaño y enlace validado (ADR-0010); apagable con `SV_UPDATE_CHECK=false`                                                                                                             | —                                                                  |

## Perímetro (defensa en profundidad)

| Capa      | Control                                                                                                                                | Verificado en                                |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Red       | `HOST=127.0.0.1`; compose `127.0.0.1:3000:3000`; contenedor no-root                                                                    | `perimeter.spec.ts`, prueba manual Docker    |
| Host      | `hostGuard`: solo `localhost`, `127.0.0.1`, `[::1]` (+ `SV_ALLOWED_HOSTS`)                                                             | `perimeter.spec.ts`                          |
| Origen    | `originGuard`: métodos mutantes exigen mismo origen y rechazan `Sec-Fetch-Site: cross-site`                                            | `perimeter.spec.ts`                          |
| Navegador | CSP `script-src 'self'`, `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`                  | `perimeter.spec.ts`                          |
| Sesión    | cookie + prueba por origen (ADR-0017); una sola activa; inactividad 15 min + vida máxima absoluta 12 h; `clear()` al cerrar el proceso | `session-proof.spec.ts`, `perimeter.spec.ts` |
| Recursos  | body máx. 2 MB (`maxRequestBodySize`), rate limits por IP                                                                              | `rate-limiter.spec.ts`                       |

## Notas de amenaza honestas

1. **RAM no es borrado criptográfico garantizado**: la clave se sobrescribe con ceros
   al destruir la sesión (reduce la ventana), pero el GC de JS puede retener copias.
2. **Sin contraseña ni clave de recuperación no hay acceso**: no hay backdoor, reset por correo ni
   custodia en servidor. La **clave de recuperación** (256 bits, se muestra una vez) permite fijar una
   contraseña nueva; es un segundo secreto que la persona debe guardar fuera del equipo. Quien la tenga
   abre la bóveda. Ver ADR-0006.
   Perderla = perder los secretos. Es la consecuencia de que nadie (ni el propio
   servidor) pueda descifrar sin ella.
3. **Nombres de variables en claro**: son metadata necesaria para búsqueda SQL
   instantánea. Valores y notas van cifrados.
4. **Exposición en red**: pensado para localhost. Si se publica en LAN, usar un proxy
   con HTTPS y `SV_COOKIE_SECURE=true` + `SV_TRUST_PROXY=true`.
5. **CSRF**: mitigado por `SameSite=Lax` + JSON-only API. Para dureza extra detrás de
   proxy, validar `Origin` en el proxy inverso.

6. **CSV (riesgo aceptado)**: el export CSV no neutraliza valores que empiezan por `=`, `+`, `-`, `@`
   (inyección de fórmulas al abrirlo en Excel). Prefijar con una comilla simple corrompería
   contraseñas legítimas, así que el menú de exportación avisa en la propia interfaz (ISS-013).
7. **Paquete para compartir (ADR-0009)**: el archivo `.svshare` va cifrado con una clave derivada de
   la frase de paso (PBKDF2-SHA256, AES-256-GCM); su confidencialidad es exactamente la de esa frase,
   que exige 12 caracteres y que SecretVault nunca guarda. Quien tenga archivo y frase conserva el
   acceso y no hay revocación. Un archivo hostil no puede forzar un coste de KDF arbitrario
   (iteraciones acotadas) ni colar nombres inválidos o repetidos (se revalidan al importar). Frase
   incorrecta y archivo alterado dan el mismo error. Importar y previsualizar tienen límite de intentos
   por IP. Al mezclar en un proyecto existente, sobrescribir exige una petición explícita (por defecto se
   omite) y los secretos recibidos quedan marcados como importados hasta que se edite su valor.
8. **Copia de seguridad (ADR-0011)**: `POST /api/vault/backup` entrega la base SQLite completa, sin
   descifrar nada, y exige volver a escribir la contraseña maestra (mismo punto de verificación y
   mismo límite de intentos que el cambio de contraseña). Los valores y notas siguen cifrados, pero
   los nombres de proyectos, ambientes y secretos y la auditoría quedan en claro en el archivo; la
   interfaz lo avisa. Cada copia queda auditada (`vault.backup_created`).
9. **Historial de auditoría (ADR-0012)**: cambiar la retención o vaciar el historial exige la contraseña
   maestra (mismo punto de verificación y mismo presupuesto de intentos que las demás reautenticaciones)
   y es atómico. El historial no puede desaparecer sin rastro: tras vaciarlo queda un único evento
   `audit.cleared` con cuántos eventos se eliminaron; cambiar la retención deja `audit.retention_changed`.
   La retención vive en la base (migración 6), con restricciones, y viaja con las copias.
   Los cambios sobre el historial (100) y los intentos fallidos (200) se podan **aparte** de la retención,
   para que nadie pueda expulsarlos generando eventos. **Límite:** con una sesión abierta se pueden
   generar eventos corrientes y desplazar los corrientes más antiguos sin la contraseña; el historial
   no es evidencia a prueba de manipulación. Para los límites de intentos, todo el loopback cuenta como
   un solo cliente.

10. **Logo de la instancia (F-130)**: `GET /api/settings` y `GET /api/settings/logo` son públicas a propósito, porque
    la pantalla de entrada muestra la marca antes de desbloquear; no devuelven nada de la bóveda. El logo vive en
    `settings.json` (fuera de la bóveda, sin cifrar) y solo se cambia con la bóveda abierta. Defensas: solo PNG,
    JPEG o WebP decididos por la firma de los bytes (nunca SVG ni HTML), máximo 256 KB, `nosniff`, `no-store`, y el
    archivo se revalida al leerlo por si se editó a mano. Quien tenga acceso al disco puede ver o cambiar el logo.
    Lo mismo vale para el nombre, el acento y el tema por defecto (F-131): `GET /api/settings` los devuelve sin
    sesión y `PUT /api/settings/appearance` exige la bóveda abierta. El nombre se valida (1–40 caracteres, sin
    control) y el acento y el tema son listas cerradas, así que nunca llega CSS ni HTML libre a la interfaz.

11. **Ajustes de sesión (ADR-0013):** bloqueo (5, 15, 30 o 60 min) y vida máxima (1, 4, 8 o 12 h) se cambian con la
    contraseña maestra, quedan auditados y acortan las sesiones abiertas; no hay «nunca» ni más de 12 h desde la
    interfaz (el entorno puede fijar otros valores, que se conservan hasta que se cambien). Al copiar un secreto o la
    clave de recuperación, el navegador intenta vaciar el portapapeles (30 s por defecto). **No es un borrado
    garantizado:** no alcanza el historial del portapapeles del sistema ni a otras apps, puede aplazarse hasta que la
    ventana recupere el foco, no ocurre si se cierra la pestaña y puede vaciar algo copiado después en otro programa.

12. **Registros (ADR-0014):** una línea JSON por petición con campos elegidos (patrón de ruta, estado, duración),
    nunca cuerpos, cabeceras, búsquedas, direcciones literales, nombres ni valores; de los errores inesperados no se
    guarda el mensaje. El identificador de petición lo genera el servidor. Cambiar el nivel pide la contraseña y queda
    auditado. Los registros no sustituyen a la auditoría.

13. **Auditoría de la 0.4.0:** el API rechaza lo que el navegador marque como iniciado por otro sitio, también las
    lecturas (la exportación entrega texto plano); el cifrado rechaza una clave en ceros (sesión destruida durante una
    petición); la auditoría se poda por clases: vaciados (100), cambios de retención (100), cambios de ajustes (100),
    reautenticaciones fallidas (200) e intentos de entrada fallidos (200), aparte de la retención. Sustituye a las
    cuotas descritas en el punto 9. **Límites:** dentro de cada clase los más antiguos se expulsan; los intentos
    fallidos sin credenciales pueden desplazar a otros de su clase. Recargar la página cancela un vaciado del
    portapapeles pendiente. El historial no es evidencia a prueba de manipulación.

14. **Color propio (ADR-0015):** además de los acentos predefinidos se admite solo `#rrggbb` en minúsculas, validado
    en el API y al releer el archivo de ajustes; sustituye a lo dicho en el punto 10 sobre la lista cerrada.

15. **Modo escritorio (ADR-0016):** solo en el ejecutable de Windows (o con `SV_DESKTOP=true`) existen
    `POST /api/app/presence` y `POST /api/app/shutdown`, públicas a propósito. No devuelven datos, el latido no
    prolonga ninguna sesión y `hostGuard` y `originGuard` impiden que las llame una web ajena. **Límite:** un
    programa de este equipo puede apagar la aplicación (ya podía terminar el proceso) o mantenerla en marcha con
    latidos. Al apagarse, las claves en RAM se descartan y la bóveda queda bloqueada. El texto de las ventanas de
    aviso no incluye datos de la bóveda ni se interpola en ningún comando.

16. **Sesión de dos partes (ADR-0017):** la cookie `sv_session` sola no da acceso. Cada petición protegida debe
    llevar también la prueba de sesión (`X-SecretVault-Session`), que la interfaz guarda en `localStorage` del
    origen (puerto incluido) y el servidor compara en tiempo constante; sin ella, 401 sin renovar la sesión.
    Solo hay **una sesión activa**: desbloquear en otro navegador cierra la del primero, y bloquear, cambiar la
    contraseña o recuperar el acceso cierran todas. **Límites:** un script inyectado en la página puede leer la
    prueba (defensa: CSP estricta); un proceso del mismo usuario puede leer la memoria; quien ocupe el puerto
    antes de arrancar puede servir una página falsa en esa dirección. El modo escritorio abre `127.0.0.1`. Usar
    siempre `http://127.0.0.1:<puerto>`, también con Docker: `localhost` puede resolverse a `[::1]`, donde otro
    proceso podría escuchar con ese puerto y compartiría origen con la aplicación (recibiría la cookie y leería la
    prueba). El modo desarrollo (Vite, `:5173`) no cambia. Los clientes del API fuera de la interfaz deben enviar
    la cabecera.

## Checklist de revisión (para cada PR que toque auth/crypto/rutas)

1. ¿Nueva ruta? → actualizar `ROUTE_MANIFEST` + decidir si es pública (revisión).
2. ¿Nuevo campo sensible? → cifrar con AAD propio + test de round-trip y de AAD.
3. ¿Cambio en el esquema de sesiones? → tests de expiración y zeroKey.
4. Correr `bun run test:security && bun run test:architecture`.
5. Reportar explícitamente: «OWASP review: sin hallazgos» o el listado con severidad.
