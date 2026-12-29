[Documentación](../../README.es.md) › Guía · [English](../../en/guide/workflow.md)

# Flujo de trabajo

qode.cli le da al modelo una forma de trabajar, para que el esfuerzo vaya con la tarea. Se aplica a cada petición, sin que la pidas.

El método es **ODD (Organic Driven Development)**. *Orgánico* quiere decir que el proceso crece con la tarea: lo pequeño va ligero y lo grande queda en un documento que se puede continuar. También te lo enseña null, en `/help`, «Flujo de trabajo con qode».

## Qué hace

1. Solo cambia archivos cuando pediste un cambio.
2. Lee el código antes de decidir, reutiliza lo que existe y sigue las convenciones del proyecto.
3. Te pregunta cada decisión que cambia lo que vas a recibir, en vez de suponerla. Solo construye lo que pediste o elegiste.
4. Mide el tamaño de la tarea.
5. Escribe primero la prueba, cuando el proyecto tiene pruebas y está claro lo que se espera, y reproduce un fallo antes de arreglarlo.
6. Comprueba el resultado antes de decir que está listo.
7. Termina diciendo por separado qué hizo, qué comprobó y qué queda pendiente, con el riesgo del cambio.

El riesgo no depende del tamaño: una línea en un inicio de sesión puede ser de riesgo alto. Los problemas que vea fuera de lo que pediste los menciona, no los arregla.

## Tareas pequeñas y grandes

Antes de cambiar nada, el modelo tiene que medir tu petición, y ves el resultado en el chat, con el porqué al lado, como «Tarea pequeña · solo cambia cómo se ve una sección» o «Tarea grande · función nueva · añade un carrito que la tienda no tiene». Con `Ctrl+O` se despliega una explicación más larga y la respuesta a cada pregunta. Hay dos tamaños, sin término medio.

| | Cuándo | Qué pasa |
|---|---|---|
| Pequeña | Un cambio acotado con un resultado claro: un arreglo, un texto, un estilo, un elemento o una función | Se hace sin más, sin plan ni commit salvo que lo pidas |
| Grande | Una funcionalidad nueva (gestionar usuarios, un carrito, un buscador…), una migración o rediseño, varias partes que se pueden comprobar por separado o requisitos que se podrían perder | Pasa a [modo plan](modos-y-permisos.md#modo-plan), te enseña el plan y, cuando lo apruebas, abre un documento de tarea antes de cambiar archivos |

Ante la duda la trata como grande: puedes seguir trabajando sin rama, o cancelar. El número de archivos o de líneas no lo decide.

Esto no depende de que el modelo se acuerde: hasta que mide la petición, qode.cli le rechaza las ediciones y los comandos que cambian algo, y en una tarea grande se los sigue rechazando hasta que el documento está abierto. Leer siempre puede. Las preguntas que miden la tarea las responde el modelo, pero no puede rebajar una grande volviendo a medirla: si crees que se equivocó, díselo. No es una protección contra daños: para eso están los [modos y permisos](modos-y-permisos.md).

Lo que se le explica al modelo está en la carpeta [`odd/`](../../../odd/README.md) de qode.cli.

## El git de tu proyecto

La primera vez que abres qode.cli en una carpeta sin git, te pregunta si quieres crearlo, con dos ramas: `main`, la principal, y `dev`, la de desarrollo, donde se trabaja. Hace un primer commit con tus archivos y te deja en `dev`.

- Los secretos (`.env`, claves) y las dependencias (`node_modules/` y similares) se quedan fuera. Si no hay `.gitignore`, qode.cli lo escribe.
- Si git no tiene nombre o correo, te los pide y los guarda solo en ese proyecto, para que cada uno pueda tener el suyo.
- Con «Ahora no» no vuelve a preguntar en esa carpeta; la [vista de cambios](cambios.md) sigue ofreciéndolo. Nunca lo ofrece en tu carpeta personal ni por encima, ni en una carpeta que contenga otros repositorios.

Cuando una tarea grande empieza en `main` o `master`, recomienda pasar a `dev`, y la crea si hace falta. Puedes quedarte donde estás: se pregunta una vez por proyecto.

## Tareas grandes

qode.cli pasa solo a modo plan, también si estabas en manual. El plan dice qué se hace y qué queda fuera, los requisitos y los pasos. Si algo no está bien, escríbelo debajo del plan; al aprobarlo eliges si se ejecuta en modo auto o manual. No pasa a modo plan mientras la conversación tenga otra tarea grande sin terminar.

Después, antes de cambiar nada, te pregunta dos cosas:

1. **Dónde trabajar.** En una rama nueva, `feat/<nombre>`, con su propia carpeta dentro del proyecto (`.qode/worktrees/<nombre>`), o aquí mismo. Con la rama, la conversación se muda sola a esa carpeta. Tu carpeta sigue en la rama en la que estaba, y git no ve la nueva.
2. **Cuándo hacer commit.** Al terminar cada tarea, o solo cuando lo pidas.

La carpeta nueva parte del último commit. Si tienes archivos sin commit, qode.cli los enumera y pregunta: **hacer commit antes**, para que la rama nueva los tenga, o **crear el worktree sin ellos**, y se quedan donde están. Si las instrucciones de tu proyecto dicen trabajar en una sola rama, trabajar aquí sale primero, pero la rama nueva se ofrece igualmente. Sin git, sin commits o con una conversación sin guardar, solo puede trabajar aquí, y dice por qué. En una carpeta nueva vuelve a pedir los [permisos que guardaste](modos-y-permisos.md) para el proyecto, porque es otra carpeta.

El agente hace un paso cada vez: no puede completar varios de golpe ni uno que no había empezado, así que el panel de tareas avanza a la vez que el trabajo.

## Al terminar la tarea

Con el último paso de una tarea en su propia rama, qode.cli pregunta qué hacer:

- **Mejorar algo:** escribes qué y sigue en la misma rama.
- **Integrar en `dev`** (o, si no existe, en la rama de la que salió).
- **Integrar en otra rama**, elegida de una lista.
- **Dejarla así:** puedes integrarla después desde `/qode:work`.

Después de integrar en una rama que está abierta en una carpeta, como `dev`, la conversación pasa allí y el agente comprueba que todo siga funcionando junto: ejecuta las pruebas o la compilación del proyecto, o revisa lo que cambió la tarea. Si todo pasa, qode.cli ofrece borrar el worktree. Si algo falla, eliges que lo arregle allí o deshacer la integración, que deja la rama como estaba. Varias tareas se integran y comprueban de una en una.

También puedes pedirlo en el chat, para una tarea o varias («integra los worktrees en dev»): lo hace qode.cli, preguntándote como arriba, y el agente nunca fusiona por su cuenta.

Al integrar se hace un solo commit de integración, para poder revertir la tarea entera de una vez. Pregunta antes de confirmar lo que quede y deshace una integración con conflictos, ofreciendo que el agente los resuelva en la rama de la tarea. No hace nada sobre cambios sin confirmar en el destino, ni sobre archivos de allí que no están en git y la rama también trae: dice cuáles son, también al agente. Si son idénticos a los de la rama, ofrece reemplazarlos. Nunca hace push. Después puedes borrar el worktree y la rama: la conversación vuelve y el documento de la tarea se conserva.

Si el worktree aún tiene [archivos por revisar](cambios.md#por-revisar-y-ya-revisado), dice cuántos antes de borrarlo y ofrece revisarlos primero: al cerrar los cambios, la pregunta vuelve. Siguen en la lista de la rama donde integraste.

Para trabajar en varias tareas a la vez, abre otro qode.cli en otra terminal: cada tarea grande va en su propio worktree. Antes de hacer commit en una carpeta donde hay otro abierto, qode.cli lo advierte, y no borra un worktree con uno dentro.

## Pasar a producción

En `dev` se prueba el trabajo; `main` guarda lo que puede ir a producción. Nada llega a `main` hasta que tú lo digas: elige **Pasar dev a main** en `/qode:work`, o pídelo en el chat. qode.cli muestra los commits que entrarían y, cuando confirmas, los fusiona sin mover tu carpeta, que sigue en `dev`. Nunca hace push, y lo que no tiene commit no entra.

Si `main` tiene algo que `dev` no, como un arreglo urgente hecho allí, qode.cli primero lo trae a `dev`, para que lo pruebes antes de volver a pasarlo. Integrar una tarea directamente en `main` avisa de que se salta `dev`.

## El documento de tarea

Cada tarea grande tiene un archivo en tu proyecto, `odd/tasks/<nombre>.md`, que puedes leer y editar:

| Sección | Qué guarda |
|---|---|
| Plan | El plan que aprobaste, con lo que entra y lo que no |
| Requisitos | Lo que pediste, con tus palabras |
| Tareas | Los pasos del plan, con su estado; cada uno hecho lleva la prueba de que funciona |
| Riesgo | Lo que el cambio podría romper |
| Registro | Decisiones y bloqueos, para quien lo continúe |

Es parte de tu proyecto: súbelo con el código, para poder continuar el trabajo en cualquier sitio.

## Subagentes

qode.cli puede encargar partes del trabajo a **subagentes**, ayudantes suyos que no ven la conversación:

| Subagente | Qué hace | Cuándo |
|---|---|---|
| Explorador | Solo lee e informa | Entender algo pide leer mucho |
| Escritor | Edita solo los archivos y carpetas que se le dan; no ejecuta nada | Una tarea grande con partes amplias que no comparten archivos |
| Verificador | Ejecuta las comprobaciones del proyecto y busca fallos; no edita nada | Después de un cambio de riesgo alto |
| Cuatro revisores | Solo leen, cada uno buscando una cosa: riesgo, fiabilidad, resiliencia y legibilidad | Solo cuando lo pides, con `/qode:review` |

Los cambios pequeños los hace qode.cli directamente. Pueden trabajar varios a la vez. Ves a cada uno en el chat: qué está haciendo, cuánto lleva y cuánto ha gastado, que también se suma en la barra superior. Ctrl+O muestra sus informes y Esc los detiene.

Cada uno tiene su propio null, del color de su tipo: sale del que está junto al chat y ocupa su lugar en el panel **SUBAGENTES** de la derecha, con su nombre y lo que está haciendo.

`Alt+W`, `/qode:agents` o un clic en ese panel abren la **pantalla de subagentes**. A la izquierda están tu agente y sus subagentes; a la derecha, lo que hace el elegido: su encargo, las herramientas que usa, lo que devuelven, los cambios que hace y su informe. Cada uno dice además qué modelo usa y cuánto razona, que se configura con `/qode:profiles`. `a` muestra todas las sesiones del proyecto, cada una con sus agentes debajo, y `o` abre otra. `↑↓` eligen, `RePág` y `AvPág` desplazan, `f` sigue lo último y `Esc` la cierra; el ratón también sirve.

`/qode:review` revisa los cambios sin confirmar, o lo que nombres después (`/qode:review el último commit`): los cuatro revisores los leen a la vez y qode.cli te da una sola lista con lo que encontraron. No cambia nada hasta que lo pidas.

Una tarea grande de **riesgo alto** no se cierra hasta que un verificador la apruebe desde su último cambio: encontrar problemas, o no poder comprobarla, no es aprobarla. Es de riesgo alto si qode.cli lo anota en el documento o si editó permisos, contraseñas, tokens o sesiones, datos guardados o lo que se instala y publica. qode.cli te pregunta, y puedes cerrarla sin esa aprobación.

Tienen los permisos de tu sesión y su [modo](modos-y-permisos.md), y si uno necesita permiso la pregunta dice cuál pregunta. Ningún permiso deja que un explorador cambie algo, que un verificador edite un archivo ni que un escritor salga de sus rutas. El escritor y el verificador cargan tus extensiones, así que lo que ellas prohíben también les aplica. Lo que edita un escritor aparece en los cambios, como cualquier otra edición.

## Un modelo para cada rol

Todos usan el modelo de tu agente mientras no digas otra cosa. `/qode:profiles` muestra el modelo que usan el agente principal, el explorador, el escritor, el verificador y los revisores. Elige un rol para cambiar su **modelo**, cuánto **razona** y su **modelo de respaldo**, que se usa cuando el primero no está disponible o falla: un subagente repite su encargo con él (salvo que ya hubiera editado algo), y el agente principal se cambia a él y te pide que envíes el mensaje otra vez.

El **revisor del modo auto** es el modelo que revisa las acciones en el [modo auto](modos-y-permisos.md#modo-auto). En **Automático**, es el modelo reciente más barato de tu proveedor.

**Calidad**, **Equilibrado** y **Ahorro** rellenan todos los roles con los modelos más nuevos del proveedor que estás usando. El precio es la única medida de capacidad que qode.cli tiene de ellos, así que mira lo que eligieron y cambia lo que quieras.

Un cambio vale para esta conversación. **Guardar como mi predeterminado** hace que las conversaciones nuevas empiecen con él, y **Fijar a este proyecto** lo usa en ese proyecto y sus worktrees. Los dos se guardan en tu `qode.json`, nunca en el proyecto. Se respeta el modelo que elijas con `/model` o al abrir qode.cli (`--model`).

## Pull requests

qode.cli solo hace push y abre pull requests cuando se lo pides. Hasta unas 400 líneas escritas abre uno; por encima te pregunta si partirlo en pull requests encadenados, uno por parte del trabajo, cada uno sobre el anterior (recomendado), o abrir uno solo. Mandan las reglas del propio repositorio. Para abrirlos en GitHub hace falta [`gh`](https://cli.github.com) con la sesión iniciada; sin él te da el texto para pegarlo.

## Continuar otro día

`/qode:work` lista los documentos del proyecto y de todos sus worktrees. Elige uno para continuarlo, que te lleva a su carpeta, o para abrirlo. `/qode:work <nombre>` lo continúa directamente.

Si al abrir qode.cli hay una tarea sin terminar, null te lo dice y ofrece continuarla.

## Ajustes

`/qode:workflow` lo apaga o lo enciende, y elige el idioma de los documentos de tarea: el tuyo, o el inglés, que gasta menos tokens. Las dos elecciones se recuerdan. `/qode:workflow on`, `off`, `docs en` y `docs auto` lo hacen directamente.

## Tus propias reglas

Para cambiar cómo trabaja qode.cli, escribe tus reglas en `~/.pi/agent/qode-rules.md`, en el idioma que quieras: «Pregúntame antes de añadir una dependencia», «Escribe los comentarios en español». Se envían en cada petición, tal como las escribiste, y mandan sobre el flujo de trabajo de qode.cli. Cuentan desde tu siguiente mensaje, y también para los subagentes. Lo que esté entre `<!--` y `-->` no se envía.

- Valen para todos tus proyectos. Lo propio de uno va en su `AGENTS.md`, que manda sobre ellas.
- Cambian cómo trabaja el modelo, no lo que qode.cli obliga: los permisos, medir cada tarea y el documento de una grande siguen igual.

Las guías de qode.cli están en [`odd/`](../../../odd/README.md), en inglés, que es lo que lee el modelo, con su traducción en `odd/es/`. No las edites: al actualizar qode.cli se reemplazan.

## Qué esperar

Son instrucciones al modelo, no algo que qode.cli imponga: un modelo puede saltarse alguna. Los [permisos](modos-y-permisos.md) sí se aplican siempre.

Lo que diga tu proyecto en `AGENTS.md` va primero. Así que si tu proyecto trabaja en una sola rama o prueba a su manera, escríbelo ahí.

El detalle de cómo comprobar un cambio está en la skill `qode-verify`, que viene con qode.cli. El modelo la lee cuando la necesita, y tú puedes llamarla con `/skill:qode-verify`.

---

← [Modos y permisos](modos-y-permisos.md) · [Revisar los cambios](cambios.md) →
