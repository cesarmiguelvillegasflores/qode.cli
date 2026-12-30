# Registro de cambios

[English](CHANGELOG.md)

Todo lo importante que cambió en cada versión de qode.cli. Sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el [versionado semántico](https://semver.org/lang/es/). Las versiones anteriores a la 0.5.0 se numeraron después, a partir de cada subida a `main`.

## [0.8.0] - 2026-12-30

### Añadido

- Al buscar en skills.sh, detenerse en un resultado muestra su `SKILL.md` a la derecha, sin descargar la skill.
- `/qode:browser` muestra la ventana del navegador que el agente usa con Playwright, o la oculta.

### Cambiado

- El navegador de Playwright está oculto salvo que lo muestres con `/qode:browser`.
- Para comprobar una página, se le indica al agente que reutilice un solo navegador, haga él las capturas y lo cierre, mientras los subagentes solo las leen: cada navegador puede ocupar medio gigabyte.

### Corregido

- Un subagente que ya terminó no deja su conversación en memoria; su pantalla la lee del disco.
- El servidor MCP de Playwright funciona sin Google Chrome: usa tu Chromium.

## [0.7.1] - 2026-12-28

### Añadido

- Los menús de las pantallas de skills, MCP y plugins se abren centrados sobre ellas, no en el chat donde trabaja el agente.
- La pregunta de borrar el worktree de una tarea vuelve después de revisar sus cambios.
- Lo que qode.cli pregunta por su cuenta, como qué hacer con una tarea terminada, se pregunta abajo en el chat.
- Con una pregunta o un permiso pendiente, puedes abrir lazygit y las pantallas de cambios, skills y MCP, agentes, procesos y documentación; la pregunta sigue ahí al volver.
- La integración de tareas se puede pedir en el chat, una o varias: qode.cli pregunta y fusiona, y el agente no fusiona por su cuenta.
- Después de integrar una tarea, el agente comprueba que `dev` siga funcionando; si no, se arregla allí o se deshace la integración.
- Pasar `dev` a `main`, desde `/qode:work` o el chat: muestra antes los commits y nunca ocurre solo.
- Con otro qode abierto en la misma carpeta, qode.cli advierte antes de hacer commit allí y conserva su worktree.

### Corregido

- El modo auto bloquea mucho menos el trabajo normal: lo que su revisor iba a bloquear lo lee ahora una segunda vez, razonando antes de decidir. Además te pregunta tras 20 bloqueos en una sesión, no solo tras 3 seguidos.
- El modo auto ya no bloquea lo que aprobaste en una pregunta: su revisor lee ahora la pregunta y la opción elegida, no solo su título.
- Una integración que no se completa dice por qué y qué archivos estorban, también al agente. Los archivos que no están en git pero son idénticos a los de la rama se pueden reemplazar.

### Cambiado

- El worktree de una tarea grande se crea dentro del proyecto, en `.qode/worktrees/`, que se le indica a git que ignore. Los creados antes, junto al proyecto, siguen funcionando.
- Con archivos sin commit, una tarea grande los enumera y pregunta si hacer commit antes de crear su worktree o dejarlos fuera.

## [0.7.0] - 2026-12-27

### Añadido

- La vista de cambios separa lo que te falta por revisar de lo ya revisado (Alt+V marca un archivo, Alt+T todos), así los commits del agente no se llevan los cambios de una tarea grande antes de que los veas. Cada rama tiene su propia lista, guardada aparte dentro de `.git`, desde donde nada la sube.
- El tamaño de una tarea se despliega con Ctrl+O: una explicación más larga y la respuesta a cada pregunta.
- En una carpeta sin git, qode.cli ofrece crearlo la primera vez que la abres, con un primer commit y las ramas `main` y `dev`; los secretos y las dependencias quedan fuera, y tu nombre y correo se guardan solo en ese proyecto.
- Una tarea grande que empieza en `main` o `master` recomienda trabajar en `dev`.
- Al terminar una tarea grande en su propia rama, qode.cli ofrece mejorar algo o integrarla en `dev` o en otra rama, y después borrar su worktree y su rama. También más tarde, desde `/qode:work`. Nunca hace push.

### Corregido

- El panel de tareas de una tarea grande avanza paso a paso: el agente ya no puede hacer todo el trabajo y marcar todos los pasos al final.
- Una tarea medida como grande ya no se puede rebajar a pequeña volviendo a medirla.
- Una tarea de riesgo alto ya no la cierra un verificador que encontró problemas o no pudo comprobarla: tiene que aprobarla.
- Los archivos de autorización, tokens y sesiones cuentan como seguridad.
- Las sesiones de un worktree borrado siguen en el panel de sesiones, y al abrir una sigue en la carpeta principal.
- El panel de sesiones muestra también las de los otros worktrees del proyecto, con su rama: una conversación que había pasado a un worktree no aparecía desde la carpeta principal.
- Una tarea grande ofrece una rama nueva también cuando el proyecto trabaja en una sola (trabajar aquí sale primero), y dice por qué cuando no puede ofrecerla.

### Cambiado

- pi pasa a 1.12.0, que corrige una denegación de servicio al leer rangos de versiones (`semver`).
- Junto a «Tarea pequeña» o «Tarea grande», el modelo dice ahora por qué lo decidió.
- Una tarea grande empieza sola en modo plan, también desde manual, y el plan que apruebas queda escrito en su documento de tarea, con los pasos del plan como tareas.
- Las reglas del flujo de trabajo dicen qué hacer cuando falta una herramienta y dan ejemplos de tareas pequeñas y grandes.
- Las reglas del flujo de trabajo son más claras en algunas cosas: el modelo reutiliza lo que el proyecto ya tiene, menciona otros problemas en vez de arreglarlos, valora el riesgo aparte del tamaño, reproduce un fallo antes de arreglarlo y termina cada cambio diciendo por separado qué hizo, qué comprobó y qué queda pendiente.

## [0.6.0] - 2026-12-26

### Añadido

- qode.cli está preparado para instalarse como paquete de npm: lleva solo lo necesario para ejecutarse, ya compilado, con la versión de pi probada, y cada versión se publica en el apartado Packages del repositorio.
- El agente busca en la web (con Exa, sin cuenta) y lee páginas. Leer una página pregunta, o se revisa en modo auto. Si ya tienes herramientas `web_search` o `web_fetch`, se usan las tuyas.
- En `/help`, «Skills», «Servidores MCP» y «Extensiones y paquetes» abren su propia lista: qué son, cómo instalarlos o crearlos, la lección de null y los tuyos.
- Pantallas para skills (`/qode:skills`), servidores MCP (`/qode:mcp`) y plugins (`/qode:plugins`), entre las que se cambia con `Tab` (`Alt+E`): lo tuyo, para apagarlo o quitarlo, y debajo lo que puedes añadir.
- Servidores MCP que se añaden con `Enter` (Expo, Sentry, Linear, Notion, Vercel, Supabase, Stripe, Canva, GitHub, Context7, Playwright y más) o se buscan en el registro oficial. Se abre el navegador si hace falta tu cuenta; lo demás que necesite (un token, una cabecera, parte de su dirección) se te pide, con los secretos ocultos. Cualquier otro servidor se añade pegando su URL. Se puede usar al momento, sin `/reload`, y cada uno dice cuántas herramientas da o por qué ninguna, y deja ver cuáles son y qué hace cada una.
- Las skills de Anthropic y una búsqueda en skills.sh: se descarga solo esa skill, y la ves antes de instalarla.
- Los plugins más descargados de npm y su búsqueda.
- La skill `skill-creator` de Anthropic viene con qode.cli (Apache 2.0): pídele una skill con tus palabras.
- Una pantalla de documentación (`Alt+H`, `/qode:docs`) que muestra dentro de la terminal las mismas páginas que GitHub, en tu idioma, con páginas nuevas sobre qué son ODD, las skills, los servidores MCP y las extensiones.
- Un flujo de trabajo para el modelo (ODD): te pregunta cada decisión tuya en vez de suponerla, mide cada tarea antes de cambiar nada, la comprueba y termina con lo pendiente y su riesgo. Las ediciones y los comandos que cambian algo se rechazan hasta medir la petición, y una tarea grande necesita antes su documento. `/qode:workflow` lo apaga.
- Las tareas grandes tienen, si quieres, rama y carpeta propias, y un documento de tarea (`odd/tasks/<nombre>.md`) con tus requisitos, las tareas y la prueba de cada una, el riesgo y un registro. El panel TAREAS lo sigue.
- `/qode:work` muestra, abre y continúa esos documentos desde cualquier worktree, y null te avisa al abrir si hay uno sin terminar.
- Subagentes exploradores: qode.cli puede enviar varios ayudantes que solo leen, cada uno con una pregunta, y recibir sus informes. Ves lo que hace y gasta cada uno.
- En `/help`, «Flujo de trabajo con qode» abre su propia lista: una lección sobre cada parte (ODD, subagentes, modelos y perfiles, revisión del código, pull requests), las guías que sigue la IA para leerlas en tu idioma, y tus reglas.
- Tus propias reglas: lo que escribas en `~/.pi/agent/qode-rules.md`, en el idioma que quieras, se envía en cada petición y manda sobre el flujo. Las guías que sigue el modelo tienen además una copia en español.
- Antes de hacer push o abrir un pull request, el modelo mide el cambio: por encima de unas 400 líneas escritas pregunta si partirlo en pull requests encadenados.
- `/qode:review`: cuatro subagentes que solo leen buscan en tus cambios riesgos y problemas de fiabilidad, resiliencia y legibilidad.
- Una tarea grande de riesgo alto no se cierra hasta que un verificador la haya revisado, salvo que tú lo decidas.
- Subagentes escritores, que solo editan los archivos y carpetas que se les dan, y un subagente verificador, que comprueba un cambio y no edita nada.
- `/qode:profiles`: elige el modelo, cuánto razona y un modelo de respaldo para el agente principal y cada tipo de subagente, con perfiles Calidad, Equilibrado y Ahorro hechos con los modelos de tu cuenta, para la conversación, como predeterminado o para un proyecto.
- Cada tipo de subagente tiene un null de su color (una imagen pequeña en kitty) que sale del chat hacia el nuevo panel SUBAGENTES, y una pantalla (`Alt+W`, `/qode:agents`) para seguir lo que hacen tu agente y sus subagentes, en esta sesión o en todas las del proyecto.
- El agente puede lanzar un comando lento o un servidor, seguir con otra cosa y enterarse solo cuando termine, con los mismos permisos que cualquier comando.

### Cambiado

- El panel de estado muestra los tres primeros servidores MCP y plugins, con `Alt+E` (o un clic) para verlos todos, separados de la sesión.
- Un plugin que trae varias extensiones es uno solo también en la pantalla de plugins, con el mismo nombre que en el panel.
- Cuando el agente te pregunta algo, la primera opción sale como recomendada y escribes tu propia respuesta directamente en la última fila, sin elegir antes «Otra respuesta…».
- qode.cli ahora abre en modo auto, y el modo auto ya no pregunta: además de editar el proyecto, ejecuta los comandos y todo lo demás después de que un segundo modelo los revise, y bloquea lo que puede hacer daño. El modo manual pregunta como antes (Shift+Tab). Sin interfaz no cambia nada.
- Tras un plan eliges ejecutarlo en modo auto o manual, o escribes qué mejorar y lo recibes rehecho.
- Dicta el mensaje con la voz (`Alt+M` o `/qode:voice`), transcrito en tu equipo.
- Las imágenes pegadas muestran una miniatura sobre el chat antes de enviarlas.
- qode.cli suena cuando el agente te pide algo y cuando termina; `/qode:sound` lo desactiva.
- La flecha arriba recupera también lo que escribiste en sesiones anteriores del proyecto.
- El panel ESTADO dice qué perfil se está usando.
- La pantalla de subagentes dice qué modelo usa cada agente y cuánto razona.
- El agente puede hacerte preguntas de opción múltiple: marcas las que quieras, añades la tuya y las envías.
- El recorrido de bienvenida explica ahora el panel SUBAGENTES, y la ayuda y la documentación hablan de `AGENTS.md`, las notas del proyecto para cualquier modelo.
- Los nombres que estaban en español para todos ahora están en inglés: los temas de `/help` (`/help context`) y los archivos de permisos guardados y de uso del plan (`qode-permissions.json`, `qode-usage.json`). Un `qode-permisos.json` que ya tengas sigue funcionando.

## [0.5.0] - 2026-12-25

Entiende y controla lo que hace la IA: una vista de cambios a pantalla completa en la que null explica el código, tu propio editor, lazygit y los procesos en segundo plano.

### Añadido

- Vista de cambios a pantalla completa (`Ctrl+R`): archivos por worktree, el archivo entero con lo agregado y lo eliminado, selección y edición ahí mismo.
- null explica los cambios de un archivo, o las líneas que señales, y responde preguntas sobre ellos (`Ctrl+N`).
- Tu propio editor: `Ctrl+E` en los cambios, `Ctrl+G` en el chat y `/editor` para elegirlo.
- lazygit dentro de qode.cli (`Alt+G`), con cómo instalarlo si no lo tienes.
- Panel PROCESOS, y `Alt+S` para pausar, reanudar o terminar lo que sigue en segundo plano, en Linux, macOS y Windows.
- Permisos por comando, que se pueden recordar para el proyecto y quitar con `/permissions`, y `--allow` para `-p`.
- El agente pregunta con opciones cuando tiene una duda, y apunta los pasos de un trabajo largo aunque no haya plan.
- Las imágenes pegadas salen como `[Imagen 1]` y se envían con el mensaje.
- Ofrece crear el repositorio de git si la carpeta no lo tiene.
- Documentación por apartados, con capturas, en inglés y español.

### Cambiado

- Los paneles laterales son fijos, más anchos y empiezan arriba: ESTADO, CAMBIOS, PROCESOS y TAREAS. Las sesiones se abren en el centro con `Alt+R`.
- El panel CAMBIOS muestra solo los 5 últimos archivos sin confirmar.
- Pregunta antes de detener al agente para cambiar de sesión.

### Corregido

- Las opciones de un permiso quedan siempre a la vista, aunque el comando sea largo.
- `Ctrl+G` ya no deja la conversación en la terminal al cerrar.
- Ya no aparece el aviso de versión nueva de pi.

## [0.4.1] - 2026-12-24

### Cambiado

- La columna lateral se centra en la pantalla entera.
- null, el logo y los botones de idioma, en el README.

## [0.4.0] - 2026-12-24

Modos, paneles laterales y un editor.

### Añadido

- Modos plan, manual y auto (`Shift+Tab`). Los pasos de un plan aprobado se convierten en tareas.
- Paneles laterales: estado, tareas, sesiones y cambios.
- Revisión de los cambios sin confirmar (`Ctrl+R`) y un editor de archivos integrado.
- Bienvenida en la que null explica toda la pantalla, y despedida con el resumen de la sesión.
- Qode Theme Dark y Qode Theme Light.
- Velocidad de respuesta en la barra superior, y nivel de razonamiento con `Shift+↑` y `Shift+↓`.
- `grep`, `find` y `ls` activados, para buscar sin pedir permiso.

### Cambiado

- null está siempre junto al chat y representa lo que hace el agente.

## [0.3.0] - 2026-12-23

qode.cli estrena su propio aspecto, y llega null. Primera versión publicada como código abierto.

### Añadido

- Pantalla de inicio con el logo en pixel art, y una barra superior fija con el contexto, el costo y el uso del plan.
- null, la mascota, con un recorrido guiado y lecciones de cada tema (`Ctrl+H`).
- Temas con `/theme`.
- Inglés y español con `/language`.
- Menú de comandos (`Ctrl+P`) y panel de atajos (`Ctrl+K`). Todos los menús se abren en el centro.
- `/clear` para empezar un chat vacío.
- README y licencia MIT.

## [0.2.0] - 2026-12-22

qode.cli empieza a usar la interfaz de pi, con sus propios permisos.

### Añadido

- La interfaz de pi, con sus sesiones, modelos y comandos.
- El agente puede editar archivos y ejecutar comandos, siempre con tu confirmación y mostrando antes los cambios.
- Los comandos peligrosos y todo lo que esté fuera del proyecto siempre preguntan.

## [0.1.0] - 2026-12-22

La primera versión: un chat con un modelo de IA en la terminal.

### Añadido

- Comando `qode`, con `--version`.
- Chat interactivo conectado a un modelo de IA, con `/help` y `/tools`.
- Herramientas para leer los archivos del proyecto.

[0.8.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.7.1...v0.8.0
[0.7.1]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.4.1...v0.5.0
[0.4.1]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/releases/tag/v0.1.0
