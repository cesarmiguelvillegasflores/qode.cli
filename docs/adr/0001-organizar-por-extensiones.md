# ADR-0001: Organizar qode por extensiones de Pi

**Estado:** Aceptado
**Fecha:** 2026-12-22
**Decide:** Cesar Miguel Villegas Flores

## Contexto

qode no es un fork: abre Pi con `main()` y le añade extensiones. Hoy solo tiene
los permisos, pero están previstos la pantalla de inicio, el tema, la barra de
estado, las tareas y los subagentes. Con todo en `src/`, sería difícil saber qué
archivo pertenece a cada función. Además, el paquete se compilará para npm y lo
mantiene una sola persona, así que la estructura debe ser sencilla.

## Decisión

Una carpeta por función en `src/extensiones/`, con estas reglas:

1. `cli.ts` solo lee argumentos y reúne las extensiones.
2. El `index.ts` de cada extensión es lo único que se importa desde fuera de ella
   y lo único que registra eventos, comandos o interfaz en Pi.
3. La lógica va en módulos aparte que no usan la interfaz, para poder probarlos
   sin abrir Pi.
4. Una extensión no importa a otra. Lo que necesiten dos se mueve a `src/comun/`,
   que se creará cuando haga falta.
5. Las pruebas van en `pruebas/`, con la misma división, fuera de lo que se
   publicará.
6. Antes de escribir algo, se comprueba si Pi ya lo ofrece.

## Opciones consideradas

| Opción | A favor | En contra |
| --- | --- | --- |
| **A. Carpeta por extensión** (elegida) | Coincide con el modelo de Pi; cada función se añade o quita entera | Alguna carpeta tendrá un solo archivo |
| B. Todo en `src/` | Lo más simple hoy | Se mezclan las funciones al crecer |
| C. Capas (dominio, aplicación, infraestructura) | Aísla de Pi | Cada cambio toca varias carpetas; demasiado para un programa que depende de Pi |
| D. Un paquete npm por extensión | Se podrían instalar por separado | Varias versiones y publicaciones que mantener |

## Consecuencias

- Es más fácil añadir funciones y probar su lógica.
- qode sigue ligado a la API de extensiones de Pi, y un cambio en ella puede
  obligar a adaptar los `index.ts`.
- Si alguien quiere usar una extensión sin qode, habrá que revisar la opción D.
