<div align="center">

<h1><picture><source media="(prefers-color-scheme: dark)" srcset="imagenes/logo-oscuro.svg"><img alt="qode.cli" src="imagenes/logo-claro.svg" width="420"></picture></h1>

<p><strong>Un agente de programación que vive en tu terminal</strong></p>

<a href="README.md"><picture><source media="(prefers-color-scheme: dark)" srcset="imagenes/idioma-en-oscuro.svg"><img alt="English" src="imagenes/idioma-en-claro.svg"></picture></a>
<a href="README.es.md"><picture><source media="(prefers-color-scheme: dark)" srcset="imagenes/idioma-es-activo-oscuro.svg"><img alt="Español" src="imagenes/idioma-es-activo-claro.svg"></picture></a>

</div>

Tú pides y él lee, ejecuta y edita el código de tu proyecto, y te pregunta antes de tocar nada, salvo que le des más libertad.

> [!WARNING]
> **qode.cli está en desarrollo activo.** Funciona y se usa a diario, pero los comandos, los atajos, los textos y la configuración pueden cambiar sin aviso. Todavía no hay versiones publicadas ni paquete de npm: por ahora se ejecuta desde un clon de este repositorio.

## ¿Agente o harness?

Las dos cosas, según desde dónde se mire:

- **Para quien lo usa, es un agente de programación**: describes lo que necesitas, y él investiga, propone y cambia tu código.
- **Por dentro, es un harness**: el programa que rodea a un modelo de IA y le da herramientas, permisos, modos, sesiones y una interfaz. El modelo lo pones tú, del proveedor que prefieras.

qode.cli está construido sobre [pi](https://github.com/earendil-works/pi), que aporta el bucle del agente, el acceso a los modelos, las herramientas, las sesiones y la base de la interfaz. No es un fork: abre pi con su propio conjunto de extensiones encima, así que las opciones, los subcomandos y los comandos con `/` de pi también funcionan en qode.cli.

## Requisitos

- [Node.js](https://nodejs.org/) **22.19 o posterior** (se recomienda 24 LTS o posterior). Node ejecuta directamente el TypeScript de qode.cli: no hay nada que compilar.
- [git](https://git-scm.com/).
- Una cuenta con un proveedor de modelos compatible con pi: una suscripción de Anthropic (Claude) o ChatGPT, una clave de API (Anthropic, OpenAI, Gemini, OpenRouter…), o un servidor local o compatible con OpenAI.

## Instalación

```bash
git clone https://github.com/cesarmiguelvillegasflores/qode.cli.git
cd qode.cli
npm install --omit=dev
npm link
```

`npm link` deja el comando `qode` disponible en cualquier carpeta. Si prefieres no enlazarlo, ejecuta `node src/cli.ts` desde esa carpeta.

Es posible que npm avise de que `protobufjs` tiene un script de instalación que no se ejecutó; qode.cli no lo necesita.

## Primeros pasos

Abre qode.cli en la carpeta del proyecto en el que quieras trabajar:

```bash
cd ~/mi-proyecto
qode
```

La primera vez:

1. Pulsa Enter para abrir el chat. null, la mascota de qode.cli, te explica la pantalla: Enter sigue y `Esc` lo salta.
2. Ejecuta `/login` para entrar con una suscripción o añadir una clave de API (o define `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`… antes de empezar).
3. Ejecuta `/model` para elegir el modelo.
4. Escribe lo que necesites y pulsa Enter.

Otras formas de abrirlo:

```bash
qode "explica la estructura de este proyecto"  # abrir con un mensaje ya enviado
qode -p "¿qué hace src/cli.ts?"                # mostrar la respuesta y salir (solo lectura)
qode -c                                        # continuar la última sesión de esta carpeta
qode -v                                        # la versión de qode.cli
qode --help                                    # todas las opciones (las de pi)
```

## Modos y permisos

`Shift+Tab` o `/mode` eligen cuánta libertad tiene el agente. Cada sesión empieza en manual.

| | Plan | Manual | Auto |
|---|---|---|---|
| Leer y buscar | sí | sí | sí |
| Editar archivos del proyecto | no | pregunta | sí |
| Comandos de solo lectura (`git status`) | sí | sí | sí |
| Otros comandos (`npm test`) | no | pregunta | pregunta |
| Editar archivos fuera del proyecto | no | siempre pregunta | siempre pregunta |
| Comandos peligrosos (`rm -rf`) | no | siempre pregunta | siempre pregunta |
| Archivos con claves (`.env`, claves privadas) | leer: siempre pregunta | siempre pregunta | siempre pregunta |
| Servidores MCP y otras extensiones | siempre pregunta | pregunta | pregunta |

- **Cuando pregunta**, muestra exactamente lo que va a hacer, y tú lo permites una vez, durante esta sesión, siempre en este proyecto (comandos y otras herramientas) o lo bloqueas. «Siempre pregunta» significa que solo se puede permitir una vez, y ningún permiso guardado lo salta.
- **El permiso es del comando, no de todo bash**: permitir `npm test` no permite `npm publish`. De subórdenes conocidas (`git commit`, `npm run build`, `cargo test`…) se recuerda el prefijo; de lo demás, el comando exacto.
- **Los permisos guardados** se ven y se quitan con `/permissions`. También puedes escribir reglas para prohibir en `qode-permisos.json`.
- **Editar archivos y ejecutar comandos son permisos separados**: permitir ediciones nunca permite comandos.
- **Los cambios en `.git` y `.pi` siempre preguntan**, también en modo auto, porque pueden ejecutar código.
- **Cuando tiene una duda** que solo tú puedes resolver, te pregunta con opciones para elegir, o escribes tu respuesta.
- **En modo plan** el agente investiga y te muestra un plan. Apruébalo para seguir en modo manual o auto, o sigue planeando. Sus pasos se convierten en los todos.
- **Tareas**: en un trabajo de varios pasos, con o sin plan, el agente los apunta y los va tachando al avanzar.
- **Sin interfaz** (`-p`, modo JSON, entrada o salida redirigidas), todo lo que necesita permiso se bloquea, así que esos modos son de solo lectura, salvo los permisos guardados y lo que indique `--allow`: `qode -p --allow "edit,npm test" "arregla las pruebas"` (`edit` es editar dentro del proyecto; `npm test *` admite más argumentos).

> [!IMPORTANT]
> Reconocer comandos peligrosos y archivos con claves es una orientación, no un entorno aislado: un comando o script que apruebes puede leer o escribir todo lo que pueda tu usuario.

## Funciones

### Interfaz

- **Barra superior**: carpeta, rama, modelo y nivel de razonamiento, además de lo que llevas consumido: contexto, costo, velocidad de respuesta (tokens por segundo) y el uso de tu plan con cuándo se reinicia (Anthropic, ChatGPT/Codex y OpenRouter).
- **Paneles laterales**, en terminales de al menos 114 columnas y 21 filas.
  - **ESTADO**: proyecto, ruta, rama, modelo, modo, la sesión actual (haz clic en ella para abrir las sesiones), y tus servidores MCP y plugins (`●` listo, `◐` conectando, `○` no disponible).
  - **CAMBIOS**: los últimos 5 archivos cambiados y sin confirmar, con `✦` en los que el agente editó en esta sesión. `Ctrl+R` los muestra todos.
  - **PROCESOS**: los comandos de este proyecto que siguen en segundo plano, como un servidor local, y cuánto llevan en marcha. Solo aparece cuando hay alguno (solo en Linux). Con `Alt+S`, o con un clic, puedes pausarlos, reanudarlos o terminarlos.
  - **TAREAS**: los pasos del trabajo en curso o del plan aprobado. Solo aparece cuando hay pasos.
- **Sesiones** (`Alt+R`): tus conversaciones en este proyecto, en un panel centrado. Enter abre la elegida y `Tab` le cambia el nombre.
- **Menú de comandos** (`Ctrl+P`) y **panel de atajos** (`Ctrl+K`): todo lo que puedes hacer, con búsqueda y ejecutable desde la lista.
- **Menús centrados**: `/settings`, `/model`, `/resume`, `/mcp`… se abren sobre la conversación en vez de ocupar el lugar del chat.

### null y la ayuda

- **null trabaja con el agente**: el borde del chat dice si está pensando, explorando, construyendo, ejecutando o conectando, y null lo representa a su lado.
- **Ayuda** (`Ctrl+H` o `/help`): elige un tema y null te lo enseña en persona mientras sigues usando qode.cli, o haz a tu modelo una pregunta libre sobre pi y qode.cli.
- **Bienvenida** (`/welcome`): null vuelve a explicar toda la pantalla.
- **Resumen de la sesión**: al cerrar qode.cli, null se despide con lo que hiciste (tiempo, mensajes, herramientas, modelo, costo y tokens) y el comando para reanudar la sesión. Si prefieres que la conversación quede en tu terminal, pon en `transcript` la salida al cerrar la pantalla completa, en `/settings`.

### Cambios y editor

- **Revisar los cambios** (`Ctrl+R` o `/qode:changes`): a pantalla completa, los archivos sin confirmar en git, los haya cambiado quien los haya cambiado, por worktree (rama y carpeta), junto al archivo elegido entero, con lo agregado y lo eliminado. `Enter` pasa al archivo, para moverte por él, señalar con `Shift` o el ratón, saltar entre cambios con `[` `]` y editarlo ahí mismo con `E`; en la lista, edita `Tab`. Si la carpeta no tiene un repositorio de git, te ofrece crearlo.
- **null explica los cambios**: pulsa `Ctrl+N` en un archivo, o tras señalar en él unas líneas, y null va hasta ellas y te cuenta lo que la IA hizo ahí, nube a nube. Después puedes preguntarle con `P`. Usa tu modelo actual, aparte de la conversación.
- **Tu propio editor** (`Ctrl+E` en los cambios): abre el archivo, en la línea donde estás, en Neovim, LazyVim, Vim, Helix, VS Code, Zed… y al volver los cambios están al día. Por defecto es el de tu sistema (`$VISUAL` o `$EDITOR`); `/editor` muestra los que tienes instalados, y permite usar siempre el tuyo en vez del de qode.cli. Con `Ctrl+G`, en el chat, también escribes en él tu mensaje.
- **lazygit** (`Alt+G`, `/lazygit` o clic en la rama del panel ESTADO): commits, ramas, push, conflictos e historial con [lazygit](https://github.com/jesseduffield/lazygit), en toda la terminal; con `q` vuelves a qode.cli. Es un programa aparte: si no lo tienes, qode.cli te muestra el comando para instalarlo en tu sistema.
- **Editor integrado**: colores de sintaxis, selección con el teclado o el ratón, copiar y pegar, y deshacer. `Ctrl+S` guarda y `Esc` cierra, y pregunta antes si queda algo sin guardar.
  - Si el agente u otro programa cambió el archivo mientras tanto, pregunta antes de sobrescribirlo.
  - Tu siguiente mensaje le dice al agente qué archivos editaste.
  - No abre archivos binarios, archivos que no son UTF-8 ni archivos de más de 1 MB.
- **Búsquedas sin interrupciones**: qode.cli activa las herramientas `grep`, `find` y `ls` de pi, así que el agente no necesita un comando, ni tu permiso, para cada búsqueda. Elige tú las herramientas con el ajuste `defaultTools` de pi (`["-grep"]` quita una, una lista de nombres las reemplaza todas) o con `--tools` y `--exclude-tools`.

### Personalización

- **Temas** (`/theme`), con vista previa al momento: Qode Theme Dark y Light, Catppuccin (Latte, Frappé, Macchiato, Mocha), Dracula, Everforest, Gruvbox, Kanagawa, Nord, One Dark, Rosé Pine y Tokyo Night, además de `system`, que sigue a tu terminal.
- **Idioma** (`/language en|es`): los textos propios de qode.cli en inglés o español. Por defecto usa el idioma de tu sistema. Los menús y avisos de pi siguen en inglés.
- **Nivel de razonamiento** (`Shift+↑` y `Shift+↓`): cuánto piensa el modelo antes de responder, entre los niveles que admite.

## Teclas y comandos

| Tecla / comando | Qué hace |
|---|---|
| `Ctrl+P` | Menú de comandos |
| `Ctrl+K`, `F1` | Panel de atajos (también `/hotkeys`) |
| `Ctrl+H` | Ayuda con null (también `/help [tema]`) |
| `Shift+Tab` | Cambiar de modo: manual, auto o plan (también `/mode`) |
| `Shift+↑`, `Shift+↓` | Subir o bajar el nivel de razonamiento |
| `Ctrl+R` | Revisar y editar los cambios sin confirmar (también `/qode:changes`) |
| `Ctrl+N` | En los cambios, pedir a null que explique el archivo o las líneas señaladas |
| `Ctrl+E` | En los cambios, abrir el archivo en tu editor |
| `Alt+G` | Abrir lazygit (también `/lazygit`) |
| `Alt+A` | Elegir un cambio en el panel Cambios (también `/qode:changes-panel`) |
| `Ctrl+V` | Pegar una imagen copiada: sale como `[Imagen 1]` y se envía con tu mensaje |
| `Alt+S` | Pausar, reanudar o terminar los procesos en segundo plano (también `/qode:processes`) |
| `Alt+R` | Abrir o renombrar una sesión (también `/qode:sessions`) |
| `Esc` | Detener al agente |
| `Ctrl+D` | Salir |
| `/login` | Conectar un proveedor de modelos |
| `/model` | Elegir el modelo |
| `/permissions` | Ver y quitar los permisos guardados |
| `Ctrl+G` | Escribir el mensaje en tu editor |
| `/editor` | Elegir tu editor |
| `/theme [nombre]` | Elegir el tema |
| `/language [en\|es]` | Cambiar el idioma de qode.cli |
| `/clear` | Chat nuevo y vacío (el anterior queda guardado) |
| `/resume` | Volver a una sesión anterior |
| `/welcome` | Volver a ver la bienvenida |
| `/settings` | Los ajustes de pi |

Los atajos y comandos propios de pi también funcionan; el panel de atajos y el menú de comandos los muestran.

## Configuración y datos

qode.cli usa la carpeta del agente de pi, `~/.pi/agent` (o la que indique `PI_CODING_AGENT_DIR`). Si ya usas pi, qode.cli comparte sus credenciales, modelos, ajustes, extensiones y sesiones. qode.cli añade ahí tres archivos:

- `qode.json`: el idioma elegido con `/language`, el editor elegido con `/editor` y si ya viste la bienvenida.
- `qode-uso.json`: el último uso conocido de tus planes, para que la barra superior lo muestre en cuanto se abre qode.cli.
- `qode-permisos.json`: los permisos que guardaste, por proyecto, y las reglas para prohibir. Nunca se leen del propio proyecto. Admite `allow` y `deny`, cada uno con `bash` (comandos) y `tools` (herramientas), arriba para todos los proyectos o dentro de `projects`.

Las sesiones también se guardan ahí, salvo que lo abras con `--no-session`. Igual que pi, qode.cli carga archivos de contexto como `AGENTS.md` o `CLAUDE.md` del proyecto en el que lo abres.

## Actualizar y desinstalar

Para actualizarlo, desde la carpeta en la que lo clonaste:

```bash
git pull
npm install --omit=dev
```

Para desinstalarlo, quita el comando y después borra esa carpeta:

```bash
npm unlink -g qode.cli
```

Tus sesiones y tu configuración se quedan en la carpeta del agente de pi.

## Hoja de ruta

- Publicar qode.cli como paquete de npm (`npm install -g`).
- Más funciones como extensiones de pi, por ejemplo subagentes.

## Contribuir

Los avisos de errores y las sugerencias son bienvenidos [en GitHub](https://github.com/cesarmiguelvillegasflores/qode.cli/issues). La rama `main` solo contiene lo necesario para usar qode.cli; el desarrollo, con las pruebas y la documentación técnica, está en `dev`. Consulta la [guía para contribuir](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/CONTRIBUTING.es.md).

## Créditos

- [pi](https://github.com/earendil-works/pi), de Earendil Works (MIT), sobre el que está construido qode.cli.
- Salvo los dos propios, los temas son adaptaciones de qode.cli de las paletas de Catppuccin, Dracula, Everforest, Gruvbox, Kanagawa, Nord, One Dark, Rosé Pine y Tokyo Night; todo el mérito es de sus autores.

## Licencia

[MIT](LICENSE) © 2026 Cesar Miguel Villegas Flores
