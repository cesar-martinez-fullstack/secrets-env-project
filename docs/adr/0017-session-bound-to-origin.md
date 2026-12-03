# ADR-0017 · Sesión de dos partes, ligada al origen, y una sola sesión activa

- Estado: Aceptado
- Fecha: 2026-12-02

## Contexto

La sesión era solo la cookie `sv_session`. Los navegadores no separan las cookies por puerto: otro servidor local
del mismo nombre (`localhost` o `127.0.0.1`) que se visite con la bóveda abierta la recibe, y con ella se puede
usar la aplicación sin la contraseña. Además, bloquear, cambiar la contraseña o recuperar el acceso no cerraban las
demás sesiones, y el modo escritorio abría `localhost`, que en otro proceso puede resolverse a otra dirección.

## Decisión

1. **La credencial tiene dos partes.** La cookie `HttpOnly` y una **prueba de sesión**, un segundo valor aleatorio de
   256 bits que el servidor entrega al abrir la sesión (`sessionProof`) y la interfaz guarda en `localStorage`. Cada
   petición protegida la envía en la cabecera `X-SecretVault-Session`. El servidor busca la sesión por la cookie y
   compara la cabecera con la prueba de esa sesión en tiempo constante. Si falta o no coincide responde igual que sin
   sesión (401) y no renueva su caducidad. `GET /api/vault/status` solo dice «desbloqueada» con las dos partes.
2. **Una sola sesión activa.** Desbloquear, crear la bóveda o recuperar el acceso cierran las demás. Bloquear y
   cambiar la contraseña cierran todas; el cambio de contraseña devuelve una sesión nueva.
3. **El modo escritorio abre `http://127.0.0.1:<puerto>`.**

## Alternativas consideradas

- Solo cabecera, sin cookie: la prueba guardada en el disco del navegador bastaría por sí sola. Con las dos partes,
  quien lea solo ese almacenamiento no tiene la sesión.
- `sessionStorage`: es por pestaña. Con una sola sesión activa, una segunda pestaña obligaría a desbloquear y
  cerraría la primera.
- Mover la cookie a otro nombre o a `__Host-`: no separa puertos.
- Escuchar también en `[::1]`: no evita que otro servidor reciba la cookie; solo cubre la suplantación.

## Consecuencias

- Positivas: lo que recibe otro servidor local no sirve; una sesión filtrada muere al bloquear, cambiar la contraseña
  o recuperar el acceso; sin dependencias nuevas ni cambio de formato de datos.
- Negativas / deuda aceptada: desbloquear en un segundo navegador cierra la sesión del primero. Los clientes del API
  fuera de la interfaz (`curl`, scripts, pruebas de carga) deben enviar la cabecera. Un script inyectado en la página
  puede leer la prueba (la defensa sigue siendo la CSP, `script-src 'self'`). Un proceso del mismo usuario ya puede
  leer la memoria del programa. Un proceso que ocupe el puerto antes de arrancar sigue pudiendo servir una página
  falsa en esa dirección.
- Qué habría que cambiar para revertirla: el middleware `requireUnlocked`, `status`, la interfaz y `openSession`.
