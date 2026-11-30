# Funcionalidades

Catálogo vivo de lo que hace SecretVault. Cada fila es una **rebanada vertical** (interfaz, API, datos y tests):
ver [la forma de trabajo](../.claude/rules/vertical-slices.md). Se actualiza en el mismo PR que la entrega.

Estados: **Hecho** (en `develop`/`main`) · **En revisión** (PR abierto) · **Planeado**.
La versión indica en qué release llega o llegará; el historial detallado está en [CHANGELOG.md](../CHANGELOG.md).

## Bóveda y acceso

| ID    | Funcionalidad                                                                     | Estado | Versión | Referencia       |
| ----- | --------------------------------------------------------------------------------- | ------ | ------- | ---------------- |
| F-001 | Crear bóveda con contraseña maestra, desbloquear, bloquear y auto-bloqueo         | Hecho  | 0.1.0   | —                |
| F-002 | Perímetro solo-localhost (bind, Host/Origin, CSP, sesión con expiración absoluta) | Hecho  | 0.1.0   | ADR-0004         |
| F-003 | Clave de recuperación (cifrado de envoltura) y recuperación de acceso             | Hecho  | 0.1.0   | PR #14, ADR-0006 |
| F-004 | Panel de seguridad: cambiar contraseña y regenerar la clave de recuperación       | Hecho  | 0.1.0   | PR #14           |
| F-005 | Actualización automática de bóvedas del formato anterior                          | Hecho  | 0.1.0   | PR #14           |

## Secretos y ambientes

| ID    | Funcionalidad                                                                         | Estado | Versión |
| ----- | ------------------------------------------------------------------------------------- | ------ | ------- |
| F-010 | Ambientes: crear, renombrar, eliminar (con conteo de secretos)                        | Hecho  | 0.1.0   |
| F-011 | Secretos: crear, editar, eliminar; listado enmascarado; revelado auditado             | Hecho  | 0.1.0   |
| F-012 | Búsqueda global por nombre, en vivo y entre todos los ambientes                       | Hecho  | 0.1.0   |
| F-013 | Importar desde `.env` pegado, con vista previa                                        | Hecho  | 0.1.0   |
| F-014 | Exportar un ambiente a `.env`, CSV o PDF                                              | Hecho  | 0.1.0   |
| F-016 | Exportar un ambiente a JSON (documento versionado con ambiente, nombre, valor y nota) | Hecho  | 0.2.0   |
| F-015 | Generador de valores aleatorios                                                       | Hecho  | 0.1.0   |

## Organización

| ID    | Funcionalidad                                                                                                                                                                                             | Estado | Versión |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------- |
| F-120 | Proyectos: agrupar ambientes en un árbol; crear, renombrar y eliminar proyectos vacíos (ADR-0007)                                                                                                         | Hecho  | 0.2.0   |
| F-140 | Compartir un proyecto o un ambiente en un archivo cifrado con frase de paso e importarlo como proyecto nuevo (ADR-0009)                                                                                   | Hecho  | 0.2.0   |
| F-141 | Importar un archivo compartido en un proyecto existente (selector con búsqueda): mezclar o crear aparte cada ambiente repetido, omitir o sobrescribir variables y marca «Importado» hasta editar el valor | Hecho  | 0.2.0   |

## Auditoría y experiencia

| ID    | Funcionalidad                                                                                           | Estado | Versión |
| ----- | ------------------------------------------------------------------------------------------------------- | ------ | ------- |
| F-020 | Historial de auditoría local (sin valores de secretos)                                                  | Hecho  | 0.1.0   |
| F-021 | Tema claro (por defecto) u oscuro, sin parpadeo al cargar                                               | Hecho  | 0.1.0   |
| F-150 | Botón «Comprobar actualizaciones» en Ajustes: informa si hay versión nueva y cómo instalarla (ADR-0010) | Hecho  | 0.2.0   |

## Despliegue

| ID    | Funcionalidad                                                              | Estado | Versión |
| ----- | -------------------------------------------------------------------------- | ------ | ------- |
| F-030 | Imagen Docker no-root con puerto solo en loopback y binario autocontenido  | Hecho  | 0.1.0   |
| F-031 | Release por tag: binarios multiplataforma, GitHub Release e imagen en GHCR | Hecho  | 0.1.0   |

## Planeado (por rebanadas, en este orden)

| ID    | Rebanada                                                                                          | Estado   | Versión |
| ----- | ------------------------------------------------------------------------------------------------- | -------- | ------- |
| F-100 | Bóvedas múltiples · 1: crear una segunda bóveda y entrar a ella (la actual pasa a ser la primera) | Planeado | —       |
| F-101 | Bóvedas múltiples · 2: archivar una bóveda perdida (se mueve el archivo, no se destruye)          | Planeado | —       |
| F-102 | Bóvedas múltiples · 3: renombrar una bóveda                                                       | Planeado | —       |
| F-103 | Bóvedas múltiples · 4: cambiar de bóveda sin reiniciar                                            | Planeado | —       |
| F-110 | Importar desde archivo: `.env`/TXT, CSV y JSON (mismo formato que se exporta), con vista previa   | Hecho    | 0.2.0   |
| F-111 | Exportar solo los secretos seleccionados (casillas en la tabla), en cualquier formato             | Hecho    | 0.2.0   |
| F-112 | Paginación por offset del listado de secretos (`limit` y `offset`, con total)                     | Hecho    | 0.4.0   |

El resto del backlog (backup y restauración, borrado automático del portapapeles, E2E en CI, etc.) está en
[TODO.md](TODO.md) y entra aquí cuando se corta como rebanada.

## Planeado · organización y Postman

| ID    | Rebanada                                                                                         | Estado | Versión |
| ----- | ------------------------------------------------------------------------------------------------ | ------ | ------- |
| F-121 | Vistas de secretos: lista (actual), tarjetas y compacta, con la preferencia guardada             | Hecho  | 0.4.0   |
| F-122 | Exportar a Postman Environment (JSON; valores como `secret`, compatible con todas las versiones) | Hecho  | 0.2.0   |
| F-123 | Importar desde Postman (Environment, Globals y variables de una colección v2.1) a un proyecto    | Hecho  | 0.4.0   |
| F-124 | Mover un ambiente a otro proyecto                                                                | Hecho  | 0.4.0   |
| F-142 | Compartir solo los secretos seleccionados (depende de F-125)                                     | Hecho  | 0.2.0   |

## Planeado · gestión de secretos y ajustes

| ID    | Rebanada                                                                                                                                                | Estado | Versión |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------- |
| F-125 | Selección múltiple y borrado en lote, con confirmación que cuenta y lista los nombres (atómico)                                                         | Hecho  | 0.2.0   |
| F-126 | Orden alfabético A→Z / Z→A, con la preferencia guardada                                                                                                 | Hecho  | 0.2.0   |
| F-127 | Orden manual por ambiente: arrastrar y soltar, con botones subir y bajar (solo en modo Manual)                                                          | Hecho  | 0.2.0   |
| F-130 | Ajustes · 1: cambiar el logo de la pantalla de entrada (PNG, JPEG o WebP; fuera de la bóveda; se ve antes de desbloquear)                               | Hecho  | 0.2.0   |
| F-131 | Ajustes · 2: nombre de la app, color de acento y tema por defecto                                                                                       | Hecho  | 0.2.0   |
| F-132 | Ajustes · 3: seguridad editable (auto-bloqueo, vida de sesión, borrado del portapapeles); pide contraseña                                               | Hecho  | 0.4.0   |
| F-133 | Ajustes · 4: copia de seguridad: descargar la base cifrada desde Ajustes, pidiendo la contraseña maestra (ADR-0011)                                     | Hecho  | 0.2.0   |
| F-134 | Idioma de la interfaz: español e inglés (selector en la entrada y en la barra; se recuerda en el navegador)                                             | Hecho  | 0.2.0   |
| F-135 | Tema con vista previa: miniatura de la interfaz a la derecha de Ajustes que cambia al elegir modo y acento; los colores salen de una paleta reasignable | Hecho  | 0.2.0   |
| F-136 | Asistente de primer arranque: idioma, nombre, logo y tema antes de crear la bóveda (se puede omitir)                                                    | Hecho  | 0.2.0   |
| F-137 | Tour guiado tras crear la bóveda: crear y revelar secretos, buscar, importar, exportar, proyectos y seguridad                                           | Hecho  | 0.2.0   |
| F-138 | Registro (logs) estructurado del API: JSON con nivel, id de petición y valores sensibles redactados; el nivel se edita en Ajustes (depende de F-132)    | Hecho  | 0.4.0   |
| F-139 | Auditoría: retención configurable y vaciado del historial desde Ajustes (pide contraseña)                                                               | Hecho  | 0.2.0   |
| F-143 | Importar variables sin valor si se pide, marcadas «Sin valor» para llenarlas después; nunca reemplazan una existente                                    | Hecho  | 0.5.0   |
| F-144 | Color de acento propio con vista previa, oscurecido si hace falta para que se lea (ADR-0015)                                                            | Hecho  | 0.5.0   |

Los ajustes son **por instancia** (quien tiene la bóveda abierta los administra, sin roles) y se guardan fuera de
la bóveda, en la carpeta de datos, para poder leerse antes de desbloquear. El logo solo admite imágenes
rasterizadas (el SVG puede ejecutar scripts), valida el contenido real del archivo y limita su tamaño.

## Planeado · comodidad de uso

Pedido tras usar la 0.5.0 (2026-11-29). En lo que sigue, «carpeta» es lo que hoy la interfaz llama «ambiente».

| ID    | Funcionalidad                                                                                                                                                       | Estado      | Versión |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------- |
| F-160 | Abrir la aplicación sin que se vea una terminal                                                                                                                     | Planeado    | —       |
| F-161 | Alta rápida de secretos: campos de clave y valor a la vista; se crea con Enter o con el botón «Crear» y queda listo para el siguiente. El botón «Nuevo» se mantiene | Hecho       | —       |
| F-162 | Sin ambientes sugeridos: al crear un proyecto no se proponen nombres como Local, QA o Production; la carpeta se llama como se quiera                                | Hecho       | —       |
| F-163 | Crear carpetas en línea, como en VS Code: aparece el cursor en la barra lateral, Enter crea y Escape cancela, sin ventana emergente                                 | En revisión | —       |
| F-164 | Renombrar con F2 la carpeta o el proyecto seleccionado, en línea (Enter guarda, Escape cancela), sin pasar por el icono de editar                                   | En revisión | —       |
| F-165 | Arrastrar carpetas de un proyecto a otro                                                                                                                            | Planeado    | —       |
| F-166 | Duplicar una carpeta con sus secretos                                                                                                                               | Planeado    | —       |
| F-167 | Copiar y pegar carpetas, en el mismo proyecto o en otro                                                                                                             | Planeado    | —       |

Notas para cuando se construyan:

- **F-160:** hay que decidir cómo se apaga la aplicación sin ventana y dónde se ven los errores de arranque. Falta
  verificar si el ejecutable de Windows puede ocultar la consola al compilarse en Linux, como hace hoy el release.
- **F-162:** «ambiente» pasa a llamarse «carpeta» en la interfaz, los mensajes y las exportaciones (los nombres
  internos y el formato JSON no cambian). Las bóvedas nuevas ya no crean `Local`.
- **F-163 y F-164:** alcanzables también con teclado y con los iconos actuales, sin depender solo de F2.
- **F-165:** ya se puede mover desde un diálogo (F-124); falta el arrastre y conservar una alternativa sin ratón. Los
  nombres no se pueden repetir dentro de un proyecto, así que hay que resolver el choque en el destino.
- **F-166 y F-167:** cada valor y nota va cifrado ligado a su carpeta, así que copiar exige descifrar y cifrar de
  nuevo en el servidor, en una sola transacción y con registro en la auditoría. Requiere revisión de seguridad.
- **Por decidir:** si hacen falta carpetas dentro de carpetas (hoy no existen y cambiarían el modelo de datos).

### Orden propuesto

1. F-125, F-126 y F-127 (selección, orden alfabético y orden manual).
2. F-122 (exportar a Postman) y luego F-110 y F-123 (importar desde archivo y desde Postman).
3. F-121 (vistas) y F-124 (mover ambientes).
4. Personalización (ADR-0008), cada una sobre la anterior: F-130 y F-131 (ajustes, nombre y logo), F-135 (tema),
   F-134 (idioma: los textos del asistente y del tour deben estar ya externalizados), F-136 (asistente) y F-137 (tour).
   F-138 (registro) va después de F-132, porque el nivel de log se configura en Ajustes. Se usa un registrador propio
   detrás de una interfaz `Logger` (ADR-0014).
5. F-100 a F-103 (bóvedas múltiples), F-111 (exportar seleccionados, depende de F-125) y F-112 (paginación).

El idioma es la rebanada más grande (externalizar todos los textos); se corta por pantallas, con el español como base
y respaldo. El release v0.1.0 puede cortarse antes de cualquiera de estas.
