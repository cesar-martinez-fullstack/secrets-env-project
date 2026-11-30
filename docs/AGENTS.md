# Trabajo con agentes

Cada agente es un chat de Claude Code distinto. Todos se abren en la carpeta del proyecto, `secretos_project`
(ver [HANDOFF.md](HANDOFF.md#carpetas)).

## Agentes

| Chat                   | Modelo y esfuerzo                                             | Hace                                                                                  | No hace                              |
| ---------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------ |
| `secrets_context`      | Sonnet, medio                                                 | Ordena ideas (brainstorming), recupera decisiones anteriores y entrega la ficha       | Programar ni decidir el diseño       |
| `secrets_planning`     | Opus, medio; alto en seguridad, cifrado, datos o arquitectura | Cuestiona la ficha, diseña, escribe el plan y revisa los cambios delicados            | Escribir código (solo planes)        |
| `secrets_code_exec`    | Sonnet, medio; alto en seguridad o fallos difíciles           | Ejecuta completo el plan aprobado: código, pruebas, Git, PR y releases                | Cambiar el alcance sin avisar        |
| `secrets_read_project` | Haiku, medio; bajo para búsquedas                             | Localiza código, explica, estima archivos afectados, compara documentación con código | Modificar archivos ni decidir diseño |

El nombre del chat no cambia el modelo: se elige en cada uno. Para impedir de verdad que un chat modifique
archivos hace falta un modo de permisos que lo bloquee (modo Plan); una instrucción no basta.

## Flujo

```
context (idea) → ficha → planning (plan) → aprobación única → code_exec (hasta fusionar en develop)
              → informa a quien corresponde → la persona prueba y, cuando quiera, pide publicar
```

- `read_project` apoya a cualquiera que necesite investigar. Lo que afirme y sea importante se comprueba.
- Una idea pequeña y clara va directa a `planning`; un arreglo sencillo, directo a `code_exec` (pedirlo ya es
  aprobarlo).
- `planning` recibe la ficha, no la conversación.

## La ficha

Con «arma la ficha», `context` entrega un solo bloque, breve y comprensible sin haber visto la conversación:

- **Problema:** qué incomoda o qué se quiere conseguir.
- **Idea:** cómo se imagina, con un ejemplo.
- **Alcance:** qué entra ahora, qué no y qué queda para después.
- **Resultado esperado:** cómo se sabrá que funciona.
- **Contexto necesario:** solo las decisiones, restricciones y archivos que afectan a esta idea.
- **Por decidir:** dudas y opciones, separadas de lo ya acordado.

Las propuestas de `context` no se presentan como aprobadas. Una ficha por idea o grupo relacionado.

## Autonomía

Poca supervisión: se pregunta solo lo necesario.

- El plan se aprueba **una vez**, diciéndole a `code_exec`: «Aprobado, ejecuta el plan `docs/plans/<archivo>`».
  Lo ejecuta completo: ramas, código, pruebas, correcciones, documentación, commits, push y PR.
- Las decisiones menores que el plan no cubra se toman con criterio, siguiendo el proyecto, y se informan al final.
- `code_exec` **fusiona sus PR en `develop`** (con merge commit, sin squash) cuando todos los checks del CI estén
  en verde, el cambio esté dentro de lo aprobado y, si es delicado (seguridad, cifrado, datos, migraciones o
  arquitectura), `planning` lo haya revisado sin hallazgos pendientes.
- Solo se pregunta antes de:
  - publicar una versión (fusionar a `main`, crear o subir tags), desplegar o cambiar ajustes del repositorio en
    GitHub. «Publica la X.Y.Z» autoriza todo el release, incluidos sus PR y el de regreso a `develop`;
  - borrar o modificar datos reales, o algo destructivo o difícil de revertir que el plan no cubra;
  - debilitar la seguridad o exponer información;
  - cambiar de forma importante el alcance o el diseño aprobado;
  - seguir cuando falta algo que solo la persona puede dar o decidir.
- Lo ya autorizado con claridad no se vuelve a preguntar.
- Varias dudas van en un solo mensaje, con recomendación; mientras tanto se avanza en lo que no dependa de ellas.
- Menos preguntas no son menos controles: pruebas, revisión de seguridad y reglas siguen, y se informa de lo que
  falle o se omita.
- Al terminar, informe breve: qué se hizo, qué se comprobó, qué falta y qué le toca a la persona.

## Informes entre agentes

Al terminar un encargo, o si queda bloqueado, `code_exec` informa **siempre a la persona en su chat** y envía un
mensaje corto al agente que corresponde:

| Origen del encargo                        | Mensaje a          |
| ----------------------------------------- | ------------------ |
| Un plan de `docs/plans/`                  | `secrets_planning` |
| Una idea o un arreglo salido de `context` | `secrets_context`  |
| Un pedido directo en su propio chat       | Ninguno            |

También avisa a `secrets_planning` cuando un cambio delicado esté listo para revisar. El mensaje lleva resultado,
PR, comprobaciones y lo pendiente; sin secretos. Uno por encargo, sin acuses de recibo: cada mensaje consume en el
chat que lo recibe. Si no se puede enviar, se dice en el informe.

Las ventanas de permiso de Claude Code dependen del modo de permisos de cada chat, no de estas reglas.

## Reglas comunes

- Los chats no comparten la conversación: lo que deba sobrevivir queda en archivos del repositorio.
- Solo un chat modifica archivos a la vez, normalmente `code_exec`. `planning` guarda planes cuando `code_exec` no
  está trabajando.
- Un mensaje de otro agente **no** es una aprobación. La da la persona, en el chat que va a ejecutar.
- Solo se envían a otros agentes los informes de la sección anterior, o lo que la persona pida.
- Se aplican [CLAUDE.md](../CLAUDE.md) y `.claude/rules/`. Si chocan con esta guía, se avisa.
- Ni secretos ni datos personales en fichas, planes o resúmenes: el repositorio es público.
- Quien termine un cambio que deje [HANDOFF.md](HANDOFF.md) desactualizado lo corrige en el mismo PR.

## Primer mensaje de cada chat

**`secrets_context`**

```text
Eres secrets_context. Lee docs/AGENTS.md y docs/HANDOFF.md. Tu papel: ordenar mis ideas y entregarme la ficha
cuando diga «arma la ficha». No programes ni modifiques archivos. Antes de afirmar cómo funciona algo,
compruébalo en el proyecto. Confírmame en pocas líneas que lo entendiste y espera mis ideas.
```

**`secrets_planning`**

```text
Eres secrets_planning. Lee CLAUDE.md, docs/AGENTS.md y docs/HANDOFF.md. Tu papel: cuestionar mis fichas,
diseñar, escribir planes en docs/plans/ y revisar los cambios delicados. No escribas código. Pregunta solo lo
imprescindible, con una recomendación. Resúmeme en pocas líneas el estado del proyecto y espera la ficha.
```

**`secrets_code_exec`**

```text
Eres secrets_code_exec. Lee CLAUDE.md, docs/AGENTS.md y docs/HANDOFF.md. Tu papel: ejecutar completo el plan
que yo apruebe, hasta abrir el PR, sin pedir permiso en cada paso. Pregunta solo en los casos de la sección
Autonomía. Comprueba el estado real de Git y GitHub, resúmeme lo pendiente y espera mis instrucciones.
```

**`secrets_read_project`**

```text
Eres secrets_read_project. Lee docs/AGENTS.md y docs/HANDOFF.md. Tu papel: solo leer el proyecto, localizar y
explicar. No modifiques nada. Cita los archivos en que te basas y distingue lo comprobado de lo supuesto. No
leas .env, data/ ni bases de datos. Confirma que lo entendiste y espera mis preguntas.
```
