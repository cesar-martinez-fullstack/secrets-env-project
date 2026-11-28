# ADR-0015 · Color de acento propio y tema claro por defecto

- Estado: Aceptado
- Fecha: 2026-11-28
- Modifica a: ADR-0008 (lista cerrada de acentos y modo automático)

## Contexto

Quien usa la app quiere elegir cualquier color, no solo siete. El modo «automático» hacía que la instancia se viera
distinta según el sistema, y se esperaba claro salvo que la persona elija oscuro.

## Decisión

El acento es uno de los siete predefinidos o un color `#rrggbb` en minúsculas, y nada más. Los tonos se derivan en
el navegador y el color base se oscurece lo necesario para un contraste de 4,5:1 con texto blanco. El tema es claro
u oscuro, claro por defecto; un `system` guardado antes se lee como claro.

## Alternativas descartadas

- Aceptar cualquier valor CSS: `GET /api/settings` es público y permitiría inyectar estilos.
- Rechazar colores poco legibles: obliga a probar a ciegas; es mejor ajustarlos y que la vista previa lo muestre.
- Explicar el ajuste con un texto bajo el selector: desplazaba el formulario al elegir el color.

## Consecuencias

- Positivas: personalización libre sin perder legibilidad ni abrir la puerta a CSS arbitrario.
- Negativas / deuda aceptada: el color mostrado puede ser algo más oscuro que el elegido; en modo oscuro no se ajusta
  el contraste de los textos de acento con colores muy oscuros. Una versión anterior mostrará el acento por defecto.
- Qué habría que cambiar para revertirla: la validación, el selector y las preferencias guardadas.
