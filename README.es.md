<div align="center">

<h1><picture><source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg"><img alt="qode.cli" src="assets/logo-light.svg" width="420"></picture></h1>

<p><strong>El agente de programación que te explica el código que escribe</strong></p>

<a href="README.md"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/language-en-dark.svg"><img alt="English" src="assets/language-en-light.svg"></picture></a>
<a href="README.es.md"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/language-es-active-dark.svg"><img alt="Español" src="assets/language-es-active-light.svg"></picture></a>

</div>

qode.cli es un espacio de trabajo nativo de [pi](https://github.com/earendil-works/pi) para programar con IA: reúne agentes en paralelo, tareas en vivo, cambios de Git, control de permisos, skills, servidores MCP y plugins en una sola interfaz de terminal. Impulsado por [Organic Driven Development (ODD)](docs/es/aprender/odd.md), de [Gentleman Programming](https://github.com/Gentleman-Programming).

**La IA escribe código más rápido de lo que puedes entenderlo. Con qode.cli no te quedas atrás.**

Pídele lo que necesitas y qode.cli lo programa en tu proyecto, desde la terminal. Después, null, su guía, recorre los cambios contigo y te explica qué hizo la IA en cada parte. ¿Hay unas líneas que no entiendes? Señálalas y pregúntale. Así avanzas al ritmo de la IA y el código sigue siendo tuyo.

<img src="assets/screenshots/session.webp" alt="Una sesión de qode.cli: la conversación y, al lado, el estado, los cambios y las tareas">

<div align="center">

[Instalación](#instalación) · [Funciones](#funciones) · [Documentación](docs/README.es.md) · [Versiones](https://github.com/cesarmiguelvillegasflores/qode.cli/releases) · [Contribuir](#contribuir)

</div>

> [!WARNING]
> **qode.cli está en desarrollo activo.** Funciona y se usa a diario, pero los comandos, los atajos, los textos y la configuración pueden cambiar entre versiones.

## ¿Por qué qode.cli?

- **Entiendes lo que escribe la IA**: null, su guía, te explica los cambios línea a línea, dentro de la terminal.
- **Tú tienes el control**: te muestra exactamente lo que va a hacer antes de hacerlo, y decides cuánta libertad darle.
- **No sales de la terminal**: cambios, editor, git, procesos y tareas, en un mismo sitio.
- **Tú eliges el modelo**: Claude, ChatGPT, Gemini, OpenRouter o uno local.
- **En español y en inglés**.

Para quien lo usa, es un agente de programación. Por dentro, es un *harness*: el programa que le da a un modelo de IA sus herramientas, sus permisos y su interfaz. Está construido sobre [pi](https://github.com/earendil-works/pi), y las opciones y los comandos de pi también funcionan. [Cómo funciona](docs/es/proyecto/como-funciona.md).

## Instalación

Necesitas [Node.js](https://nodejs.org/) 22.19 o posterior, [git](https://git-scm.com/), y una cuenta con un proveedor de modelos o un modelo local. En Windows, también [Git for Windows](https://git-scm.com/download/win).

```bash
npm install -g qode.cli
```

Para actualizarlo, ejecuta el mismo comando con `qode.cli@latest`. También puedes instalarlo [desde este repositorio](docs/es/primeros-pasos/instalacion.md#desde-el-repositorio). [Más sobre la instalación](docs/es/primeros-pasos/instalacion.md).

## Primeros pasos

```bash
cd ~/mi-proyecto
qode
```

<img src="assets/screenshots/startup.webp" alt="La pantalla de inicio de qode.cli">

1. Pulsa Enter. null te explica la pantalla.
2. Conecta un proveedor con `/login` y elige el modelo con `/model`.
3. Escribe lo que necesites.

[El primer uso, en detalle](docs/es/primeros-pasos/primer-uso.md).

## Funciones

### Revisa lo que cambió la IA

`Ctrl+R` muestra, a pantalla completa, todo lo que está sin confirmar, con el archivo entero y lo agregado y lo eliminado. Puedes editarlo ahí mismo. [Revisar los cambios](docs/es/guia/cambios.md)

<img src="assets/screenshots/changes.webp" alt="La vista de cambios, con la lista de archivos y lo agregado y lo eliminado">

### Entiende el código, con null

null es el agente que te ayuda a revisar el código que genera la IA. Pulsa `Ctrl+N` y recorre los cambios de un archivo, contándote lo que hizo la IA en cada parte.

<img src="assets/screenshots/changes-null.webp" alt="null se ofrece a explicar los cambios de la IA">

O señala las líneas que no entiendes, y te explica solo esas. Después puedes hacerle preguntas. [null, tu guía](docs/es/guia/null.md)

<img src="assets/screenshots/null-explains.webp" alt="null señala una línea que añadió la IA y la explica">

### Aprende mientras lo usas

¿Qué es un agente? ¿Y un token, una skill o un servidor MCP? Pulsa `Ctrl+H`, elige un tema y null te lo enseña en persona, sobre la pantalla, mientras sigues usando qode.cli. O hazle tu propia pregunta. [La ayuda](docs/es/guia/null.md#te-enseña)

<img src="assets/screenshots/help.webp" alt="La ayuda de null, con los temas que enseña: lo básico, usar qode.cli y ampliar el agente" width="420">

### Tu editor y lazygit, a una tecla

Abre cualquier cambio en Neovim, VS Code, Helix… con `Ctrl+E`, y elige cuál con `/editor`. `Alt+G` abre [lazygit](https://github.com/jesseduffield/lazygit) para los commits, las ramas y el historial. [Tu editor y lazygit](docs/es/guia/editor-y-git.md)

| Tu editor | lazygit |
|---|---|
| <img src="assets/screenshots/editor.webp" alt="El panel para elegir tu editor"> | <img src="assets/screenshots/lazygit.webp" alt="lazygit abierto desde qode.cli"> |

### Procesos y tareas a la vista

<img src="assets/screenshots/panels.webp" alt="Los paneles laterales: estado, cambios, procesos y tareas" width="420">

Los paneles laterales muestran lo que sigue en segundo plano, como un servidor local, y los pasos del plan a medida que se completan. `Alt+S` pausa, reanuda o termina un proceso. Y el agente puede lanzar algo lento, seguir con otra cosa y enterarse solo cuando termine. [Procesos y tareas](docs/es/guia/procesos-y-tareas.md)

### El esfuerzo va con la tarea

Un cambio pequeño se hace sin más. Uno grande se avisa y sus pasos se acuerdan contigo; tiene un documento de tarea con tus requisitos y, si quieres, su propia rama y carpeta, para continuarlo otro día con `/qode:work`. En los dos casos se comprueba antes de decir que está listo, y termina con lo pendiente y su riesgo. Puede enviar subagentes: exploradores que leen, escritores para partes separadas, un verificador para cambios delicados y, con `/qode:review`, cuatro revisores. Con `/qode:profiles` cada uno, y tu agente, puede usar su propio modelo. `/qode:workflow` lo apaga. [Flujo de trabajo](docs/es/guia/flujo-de-trabajo.md)

### Subagentes a la vista

Cada uno tiene un null de su color. El panel dice qué está haciendo cada cual, y `Alt+W` abre lo que dicen y gastan; con `/qode:profiles` eliges el modelo de cada uno.

<img src="assets/screenshots/agents.webp" alt="La pantalla de subagentes: un explorador, un escritor, un verificador y un revisor trabajando, cada uno de su color">

| Al lado del chat | Un modelo para cada rol |
|---|---|
| <img src="assets/screenshots/subagents.webp" alt="El panel SUBAGENTES al lado del chat, con cuatro subagentes en marcha"> | <img src="assets/screenshots/profiles.webp" alt="Los perfiles de modelos por rol"> |

### Skills, servidores MCP y plugins, desde dentro

`Alt+E` muestra los tuyos, para apagarlos o quitarlos, y lo que puedes añadir: un servidor MCP con `Enter` (se abre tu navegador si necesita tu cuenta), una skill después de leerla, o plugins que busques. Trae incluida una skill que crea skills. [Skills](docs/es/aprender/skills.md) · [Servidores MCP](docs/es/aprender/mcp.md) · [Extensiones](docs/es/aprender/extensiones.md)

<img src="assets/screenshots/mcp.webp" alt="La pantalla de MCP: tu servidor con sus herramientas, y más para añadir">

| Skills | Plugins |
|---|---|
| <img src="assets/screenshots/skills.webp" alt="La pantalla de skills"> | <img src="assets/screenshots/plugins.webp" alt="La pantalla de plugins"> |

### La documentación, en la terminal

`Alt+H` muestra estas mismas páginas sin salir de qode.cli, en tu idioma, incluido qué es ODD, una skill o un servidor MCP.

<img src="assets/screenshots/docs.webp" alt="La documentación dentro de la terminal">

### Cómodo de usar

Dicta con la voz (`Alt+M`), transcrita en tu computadora. Pega una imagen y la ves antes de enviarla. Suena cuando te pregunta algo o termina. La flecha arriba recupera lo que escribiste en sesiones anteriores. Y después de un plan decides: ejecutarlo, o decir qué mejorar.

### Permisos y modos

`Shift+Tab` cambia cuánta libertad tiene el agente:

| Modo | Qué hace |
|---|---|
| **Plan** | Investiga y propone, sin cambiar nada |
| **Manual** | Pregunta antes de editar o ejecutar comandos |
| **Auto** | El de partida: no pregunta; un segundo modelo revisa lo que puede hacer daño y lo bloquea |

En el modo manual, los comandos peligrosos, los archivos con claves y todo lo que esté fuera del proyecto siempre preguntan. Ningún modo es un entorno aislado: los dos pueden equivocarse. El agente también puede buscar en la web y leer páginas. [Modos y permisos](docs/es/guia/modos-y-permisos.md)

### Y al cerrar, un resumen

<img src="assets/screenshots/farewell.webp" alt="La despedida de null, con el resumen de la sesión" width="720">

Tiempo, herramientas, costo y tokens, y el comando para seguir donde estabas. [Sesiones](docs/es/guia/sesiones.md)

## Atajos esenciales

| Tecla | Qué hace |
|---|---|
| `Ctrl+P` | Todos los comandos |
| `Ctrl+K` | Todos los atajos |
| `Ctrl+H` | Ayuda con null |
| `Shift+Tab` | Cambiar de modo |
| `Ctrl+R` | Revisar los cambios |
| `Alt+R` | Sesiones |
| `Alt+E` | Skills, servidores MCP y plugins |
| `Alt+H` | La documentación |
| `Alt+W` | Los subagentes |
| `Esc` | Detener al agente |
| `Ctrl+D` | Salir |

[Todos los atajos](docs/es/referencia/atajos.md) · [Todos los comandos](docs/es/referencia/comandos.md)

## Documentación

| | |
|---|---|
| [**Primeros pasos**](docs/README.es.md#primeros-pasos) | Instalación, primer uso y configuración |
| [**Guía**](docs/README.es.md#guía) | Cada parte de qode.cli, con capturas |
| [**Referencia**](docs/README.es.md#referencia) | Atajos, comandos y línea de comandos |
| [**El proyecto**](docs/README.es.md#el-proyecto) | Cómo funciona y cómo se numeran sus versiones |
| [**Registro de cambios**](CHANGELOG.es.md) | Qué cambió en cada versión |

## Hoja de ruta

- Más funciones como extensiones de pi.

## Contribuir

Los avisos de errores y las sugerencias son bienvenidos [en GitHub](https://github.com/cesarmiguelvillegasflores/qode.cli/issues). La rama `main` contiene lo necesario para usar qode.cli y su documentación; el desarrollo está en `dev`. Consulta la [guía para contribuir](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/CONTRIBUTING.es.md).

## Créditos

- [pi](https://github.com/earendil-works/pi), de Earendil Works (MIT), sobre el que está construido qode.cli.
- [Gentleman Programming](https://github.com/Gentleman-Programming), de Alan Buscaglia, por Organic Driven Development (ODD), la metodología de [Gentle-AI](https://github.com/Gentleman-Programming/gentle-ai) en la que se basan el flujo de trabajo de qode.cli y la organización de su carpeta `odd/`, y por la inspiración para crear este proyecto. ¡Gracias!
- La skill `skill-creator` incluida es de Anthropic (Apache 2.0).
- Salvo los dos propios, los temas son adaptaciones de las paletas de Catppuccin, Dracula, Everforest, Gruvbox, Kanagawa, Nord, One Dark, Rosé Pine y Tokyo Night; todo el mérito es de sus autores.

## Licencia

[MIT](LICENSE) © 2026 Cesar Miguel Villegas Flores
