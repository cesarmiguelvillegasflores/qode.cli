[Documentación](../../README.es.md) › Guía · [English](../../en/guide/workflow.md)

# Flujo de trabajo

qode.cli le da al modelo una forma de trabajar, para que el esfuerzo vaya con la tarea. Se aplica a cada petición, sin que la pidas.

## Qué hace

1. Solo cambia archivos cuando pediste un cambio.
2. Lee el código antes de decidir.
3. Te pregunta solo lo que solo tú puedes decidir.
4. Mide el tamaño de la tarea.
5. Escribe primero la prueba, cuando el proyecto tiene pruebas y está claro lo que se espera.
6. Comprueba el resultado antes de decir que está listo.
7. Termina con lo que queda pendiente y el riesgo del cambio.

## Tareas pequeñas y grandes

La pregunta es si otra persona podría terminar el trabajo solo con tu petición y `git diff`.

| | Cuándo | Qué pasa |
|---|---|---|
| Pequeña | Podría | Se hace sin más, sin plan ni commit salvo que lo pidas |
| Grande | No podría: varias sesiones, esperar algo externo o requisitos que se podrían perder | Lo avisa, acuerda contigo los pasos antes de cambiar archivos y los va marcando en [TAREAS](procesos-y-tareas.md#tareas) |

El número de archivos o de líneas no lo decide.

## Apagarlo

`/qode:workflow` lo apaga o lo enciende, y la elección se recuerda.

## Qué esperar

Son instrucciones al modelo, no algo que qode.cli imponga: un modelo puede saltarse alguna. Los [permisos](modos-y-permisos.md) sí se aplican siempre.

Lo que diga tu proyecto en `AGENTS.md` o `CLAUDE.md` va primero. Así que si tu proyecto trabaja en una sola rama o prueba a su manera, escríbelo ahí.

El detalle de cómo comprobar un cambio está en la skill `qode-verify`, que viene con qode.cli. El modelo la lee cuando la necesita, y tú puedes llamarla con `/skill:qode-verify`.

---

← [Modos y permisos](modos-y-permisos.md) · [Revisar los cambios](cambios.md) →
