# ADR-0016 · Modo escritorio en Windows

- Estado: Aceptado
- Fecha: 2026-11-30

## Contexto

El ejecutable de Windows abría una terminal y la aplicación seguía en marcha aunque se cerrara el navegador. Sin
terminal hace falta otra forma de apagarla y de ver por qué no arranca.

## Decisión

El ejecutable de Windows se compila sin consola (`--windows-hide-console`) y arranca en **modo escritorio**
(`SV_DESKTOP`): usa la carpeta del ejecutable, registra en `logs/secretvault.log`, avisa en una ventana si no puede
arrancar y abre el navegador. Antes de abrir la base comprueba si ya hay una instancia en el puerto: si la hay, solo
abre el navegador, porque arrancar migra la base y la otra podría ser de una versión anterior. Solo lee el `.env`
de su carpeta o de la carpeta padre. Se apaga unos 3 minutos después de dejar de recibir latidos de las pestañas, o con el
botón «Apagar SecretVault».

Solo en ese modo existen dos rutas **públicas**: `POST /api/app/presence` y `POST /api/app/shutdown`.

- Son públicas porque se debe poder apagar con la bóveda bloqueada, y una pestaña bloqueada también cuenta.
- El latido **no toca la sesión**: si lo hiciera, una pestaña abierta impediría para siempre el bloqueo automático.
- Siguen detrás de `hostGuard` y `originGuard`: una página web ajena no puede llamarlas.

## Alternativas consideradas

- Icono en la bandeja del sistema: exige código nativo o una dependencia para la misma función.
- Apagar al instante cuando se cierra la pestaña (evento `unload`): no es fiable y recargar apagaría la aplicación.
- Exigir sesión para apagar: obligaría a escribir la contraseña solo para cerrar.

## Consecuencias

- Positivas: se abre con doble clic y no queda en marcha sin que se note; sin dependencias nuevas.
- Negativas / deuda aceptada: un programa local puede pedir el apagado (ya podía terminar el proceso) y también
  enviar latidos que la mantengan en marcha, sin alargar ninguna sesión. Un navegador que duerma la pestaña durante
  más de 3 minutos deja que la aplicación se apague. Un ejecutable sin consola y sin firmar puede despertar más
  recelo en el antivirus. Mac y Linux siguen con terminal. La comprobación de instancia es por puerto: una
  segunda copia configurada en otro puerto con la misma carpeta de datos no se detecta.
- Qué habría que cambiar para revertirla: quitar la opción de compilación y las dos rutas.
