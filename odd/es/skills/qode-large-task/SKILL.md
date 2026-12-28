<!-- translation of odd/skills/qode-large-task/SKILL.md d4bf2e121cc6 -->
---
name: qode-large-task
description: El flujo completo de una tarea grande (una función nueva, una migración, varias partes), con su documento en odd/tasks/, su rama, commits, pruebas y cómo retomarla. Se lee antes de empezar o continuar una.
---

# Una tarea grande, del pedido al informe

Una tarea grande lleva un documento, `odd/tasks/<nombre>.md`, para poder continuarla cuando la conversación ya no está, en otra sesión o por otra persona. Escríbelo para ese lector.

## 1. Entender, antes de cambiar nada

`qode_size_task` dijo que es grande, y qode pasó a modo plan. Hasta que el plan esté aprobado y el documento abierto no se puede cambiar nada: con leer y comandos de solo lectura basta.

- Lee los archivos de contexto del proyecto y el código que toca la tarea. Averigua cómo se comprueba (scripts del paquete, Makefile, CI). Si la tarea es amplia, envía exploradores (`qode_subagent`), una pregunta concreta cada uno.
- Ejecuta `git status` si es un repositorio. Un worktree nuevo parte del último commit. Si hay cambios sin confirmar, `qode_start_work` pregunta al usuario si hacer commit de ellos antes: nunca hagas tú ese commit ni los copies al worktree.
- Fija el alcance con el usuario antes de escribir ningún plan. Haz para ti la lista de lo que el pedido deja abierto y cambia lo que va a recibir: qué hace y qué deja fuera, qué contiene cada cosa, quién la usa, dónde viven los datos, qué aspecto tiene, dónde se ejecuta. Pregúntalo con `ask_user`, una pregunta por decisión, la más importante primero, cada una con la opción más pequeña primero. Sus respuestas pueden abrir otras: sigue preguntando hasta que no quede ninguna. No rellenes ninguna con lo que una aplicación así suele tener: así es como un pedido pequeño acaba sobreconstruido.
- No preguntes por lo que solo afecta a cómo lo construyes (nombres de archivos, estructura interna): decídelo.

## 2. Acordar qué y cómo

El plan dice, en breve y en el idioma del usuario:

- El alcance: qué se hace y qué queda fuera.
- Los requisitos: solo lo que el usuario pidió o eligió en una respuesta, y cómo se aceptará. Cita sus palabras exactas, textos, comandos y ejemplos. Nada se supone: si un requisito no es ninguna de las dos cosas, pregunta antes de escribirlo.
- Los pasos: cada uno deja algo que funciona y se puede comprobar, lo bastante pequeño para un commit. Un paso es un trozo de comportamiento con sus pruebas, como «iniciar sesión», no una capa como «escribir los estilos» o «probarlo todo».

Preséntalo con `present_plan` y sigue cuando se apruebe. qode escribe el plan aprobado en el documento de la tarea y toma sus pasos como tareas, así que haz que el plan se entienda solo. Si no estás en modo plan y no tienes `present_plan`, escríbelo en tu respuesta y espera la aprobación.

## 3. Abrirla

Llama a `qode_start_work` una vez, antes del primer cambio:

- `name`: unas pocas palabras con guiones, como `user-management`.
- `requirements` y `tasks`: los del paso 2. Con un plan aprobado, sus pasos son las tareas.
- `worktree`: false si las instrucciones del proyecto dicen que se trabaje en la rama actual. Solo pone primero la opción de trabajar aquí: al usuario se le ofrece igualmente la rama y decide.

El usuario elige entre una rama nueva en su propio worktree y trabajar aquí, qué hacer con los cambios sin confirmar y cuándo hacer commit. Si cancela, para y espera. Si la herramienta dice que la conversación se está mudando, para: seguirás en la carpeta nueva.

En modo plan la herramienta no está hasta que se aprueba el plan. Sin interfaz no hay herramienta: escribe tú `odd/tasks/<nombre>.md`, con la forma que se muestra abajo.

## 4. Trabajar un paso cada vez

En cada paso:

1. Márcalo en curso (in_progress) con `qode_update_work`.
2. Escribe primero su prueba cuando el proyecto tenga pruebas y el comportamiento esté claro.
3. Implementa solo ese paso.
4. Compruébalo: ejecuta las pruebas, la compilación o el propio programa.
5. Márcalo completado con su evidencia: el comando y lo que mostró, o qué comprobaste y cómo. Un paso que no pudiste comprobar queda abierto, con una nota que diga por qué.
6. Si el documento dice commit tras cada tarea, haz commit de ese paso solo, con sus archivos, con el estilo de commits del proyecto. Si dice solo cuando se pida, no lo hagas.

Un paso cada vez, para que el usuario vea avanzar el trabajo: la herramienta completa un paso por llamada, y solo uno que estaba en curso, y sin un paso en curso no se cambia nada salvo un commit. Nunca dejes las marcas para el final.

Nunca reescribas el documento a mano, y no uses `update_todos` para él. Con `qode_update_work`:

- Un requisito que el usuario añada o cambie va en `requirements`, con sus palabras, y su paso en `add`.
- Usa `log` para lo que necesitará la próxima sesión y el código no muestra: una decisión y su motivo, un bloqueo, lo que se intentó y falló.

## Delegar

Con `qode_subagent`, cuando merezca la pena:

- **Escritores**, cuando dos o más pasos son grandes y no comparten ningún archivo. Da a cada uno el paso, los requisitos que debe cumplir, las convenciones que seguir y las únicas rutas (`paths`) que puede editar. Envíalos en una sola llamada. No pueden ejecutar nada: tú ejecutas las pruebas, lees lo que escribieron y lo corriges, y solo tú marcas el paso.
- Un **verificador**, cuando el cambio es de riesgo alto. Dale los requisitos y lo que cambió, no tu opinión sobre ello. Arregla lo que encuentre y vuelve a verificar, hasta que diga `VERDICT: verified`.

Los pasos pequeños, y los que dependen unos de otros, los haces tú.

## 5. Cerrar

- Ejecuta una vez todas las pruebas.
- Anota el riesgo (`risk`) en el documento, y `highRisk` si es alto. Anótalo en cuanto lo sepas, no solo al final.
- Una tarea de riesgo alto necesita la aprobación de un verificador antes de que su último paso se pueda marcar como hecho: envíalo, arregla lo que encuentre y verifica otra vez si cambiaste algo.
- Cuenta qué se hizo, qué se comprobó y qué no, qué queda pendiente y el riesgo.
- No fusiones la rama, ni hagas push, ni borres el worktree salvo que el usuario lo pida: con la última tarea hecha, qode ofrece al usuario integrar la rama, así que no lo preguntes tú. Cuando pida integrar ramas, o pasar `dev` a `main`, llama a `qode_integrate_work`: nunca hagas tú esos merges. Cuando pida hacer push o abrir un pull request, lee antes la skill `qode-pull-request`.

## Retomar

Lee primero el documento entero y comprueba lo que hay de verdad (`git status`, `git log`, los archivos) antes de fiarte de una marca. Sigue con el siguiente paso sin terminar. Su plan ya se aprobó: no lo pidas otra vez.

## El documento

`qode_start_work` lo escribe con esta forma, en el idioma elegido para los documentos:

```markdown
# Gestión de usuarios

- Objetivo: Administrar los usuarios desde la página
- Rama: feat/user-management
- Commits: tras cada tarea

## Plan

(el plan aprobado, como lo vio el usuario)

## Especificaciones

- S1. «Quiero que la página gestione usuarios (solo frontend)»
- S2. «Registro, inicio de sesión y una página de administración para crear, editar y borrar» (su respuesta)

## Tareas

- [x] T1 — Registro e inicio de sesión
  - Evidencia: npm run build pasa; me registré y entré en /login
- [~] T2 — Página de administración
- [ ] T3 — Restringirla a administradores

## Riesgo

seguridad: las contraseñas se guardan en el navegador.

## Registro

- 2026-01-02: Trabajo empezado.
```
