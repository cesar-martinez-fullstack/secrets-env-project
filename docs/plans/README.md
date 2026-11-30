# Planes

`secrets_planning` deja aquí un archivo por cambio, `AAAA-MM-DD-nombre-corto.md`, y `secrets_code_exec` lo ejecuta
cuando la persona lo aprueba (ver [AGENTS.md](../AGENTS.md#autonomía)). El plan viaja en el mismo PR que lo
implementa. Las decisiones difíciles de revertir van además en un [ADR](../adr/README.md).

El repositorio es público: ni secretos ni datos personales.

## Plantilla

```markdown
# <Título>

- Estado: Propuesto | Aprobado | Hecho (PR #n)

## Objetivo

Qué problema resuelve y para quién.

## Alcance

Qué entra y qué no.

## Diseño

Capas y archivos afectados, datos, seguridad y decisiones tomadas con su porqué.

## Cómo sabremos que funciona

Criterios de aceptación (dado / cuando / entonces), pruebas y recorrido en el navegador.

## Riesgos y preguntas abiertas

Lo que puede fallar y lo que falta decidir, con una recomendación.
```
