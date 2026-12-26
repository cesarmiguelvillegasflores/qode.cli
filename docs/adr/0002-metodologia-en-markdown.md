# ADR-0002: La metodología, en Markdown en la raíz

**Estado:** Aceptado
**Fecha:** 2026-12-26
**Decide:** Cesar Miguel Villegas Flores

## Contexto

qode va a tener una forma de trabajar: reglas que van siempre en el prompt, guías
que se leen solo al necesitarlas y, más adelante, definiciones de subagentes. Es
texto, no código, y conviene verlo y cambiarlo sin buscarlo entre las
extensiones. Es la separación habitual.

## Decisión

Carpetas en la raíz del paquete, que llegan a `main`:

- `reglas/`: lo que va siempre en el prompt. Corto.
- `skills/`: guías en el formato de skills de Pi, con el prefijo `qode-`.
- `agentes/`: los subagentes, cuando existan.

El código que las entrega a Pi sigue en `src/extensiones/` (ADR-0001). Lo que lee
el modelo está en inglés y no se traduce.

## Opciones consideradas

| Opción | A favor | En contra |
| --- | --- | --- |
| **A. Carpetas en la raíz** (elegida) | Se ven de un vistazo; el prompt fijo queda corto | Tres carpetas más que publicar |
| B. Dentro de cada extensión | No cambia lo publicado | La metodología queda repartida |
| C. Cadenas en el código | Nada que leer al arrancar | Cambiar una regla es cambiar código |

## Consecuencias

- `main` debe llevar estas carpetas: la lista de «Publicar en main» las incluye.
- El código depende de su ruta relativa a `src/`; si algún día se compila, hay que
  conservarla.
