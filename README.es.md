<div align="center">

<h1><picture><source media="(prefers-color-scheme: dark)" srcset="imagenes/logo-oscuro.svg"><img alt="qode.cli" src="imagenes/logo-claro.svg" width="420"></picture></h1>

<p><strong>El agente de programación que te explica el código que escribe</strong></p>

<a href="README.md"><picture><source media="(prefers-color-scheme: dark)" srcset="imagenes/idioma-en-oscuro.svg"><img alt="English" src="imagenes/idioma-en-claro.svg"></picture></a>
<a href="README.es.md"><picture><source media="(prefers-color-scheme: dark)" srcset="imagenes/idioma-es-activo-oscuro.svg"><img alt="Español" src="imagenes/idioma-es-activo-claro.svg"></picture></a>

</div>

**La IA escribe código más rápido de lo que puedes entenderlo. Con qode.cli no te quedas atrás.**

Pídele lo que necesitas y qode.cli lo programa en tu proyecto, desde la terminal. Después, null, su guía, recorre los cambios contigo y te explica qué hizo la IA en cada parte. ¿Hay unas líneas que no entiendes? Señálalas y pregúntale. Así avanzas al ritmo de la IA y el código sigue siendo tuyo.

<img src="imagenes/capturas/sesion.webp" alt="Una sesión de qode.cli: la conversación y, al lado, el estado, los cambios y las tareas">

<div align="center">

[Instalación](#instalación) · [Funciones](#funciones) · [Documentación](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/README.es.md) · [Versiones](https://github.com/cesarmiguelvillegasflores/qode.cli/releases) · [Contribuir](#contribuir)

</div>

> [!WARNING]
> **qode.cli está en desarrollo activo.** Funciona y se usa a diario, pero los comandos, los atajos, los textos y la configuración pueden cambiar entre versiones. Todavía no hay paquete de npm: por ahora se instala desde este repositorio.

## ¿Por qué qode.cli?

- **Entiendes lo que escribe la IA**: null, su guía, te explica los cambios línea a línea, dentro de la terminal.
- **Tú tienes el control**: te muestra exactamente lo que va a hacer antes de hacerlo, y decides cuánta libertad darle.
- **No sales de la terminal**: cambios, editor, git, procesos y tareas, en un mismo sitio.
- **Tú eliges el modelo**: Claude, ChatGPT, Gemini, OpenRouter o uno local.
- **En español y en inglés**.

Para quien lo usa, es un agente de programación. Por dentro, es un *harness*: el programa que le da a un modelo de IA sus herramientas, sus permisos y su interfaz. Está construido sobre [pi](https://github.com/earendil-works/pi), y las opciones y los comandos de pi también funcionan. [Cómo funciona](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/es/proyecto/como-funciona.md).

## Instalación

Necesitas [Node.js](https://nodejs.org/) 22.19 o posterior, [git](https://git-scm.com/), y una cuenta con un proveedor de modelos o un modelo local. En Windows, también [Git for Windows](https://git-scm.com/download/win).

```bash
git clone https://github.com/cesarmiguelvillegasflores/qode.cli.git
cd qode.cli
npm install --omit=dev
npm link
```

Para actualizarlo, ejecuta `git pull` y `npm install --omit=dev` en esa carpeta. [Más sobre la instalación](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/es/primeros-pasos/instalacion.md).

## Primeros pasos

```bash
cd ~/mi-proyecto
qode
```

<img src="imagenes/capturas/inicio.webp" alt="La pantalla de inicio de qode.cli">

1. Pulsa Enter. null te explica la pantalla.
2. Conecta un proveedor con `/login` y elige el modelo con `/model`.
3. Escribe lo que necesites.

[El primer uso, en detalle](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/es/primeros-pasos/primer-uso.md).

## Funciones

### Revisa lo que cambió la IA

`Ctrl+R` muestra, a pantalla completa, todo lo que está sin confirmar, con el archivo entero y lo agregado y lo eliminado. Puedes editarlo ahí mismo. [Revisar los cambios](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/es/guia/cambios.md)

<img src="imagenes/capturas/cambios.webp" alt="La vista de cambios, con la lista de archivos y lo agregado y lo eliminado">

### Entiende el código, con null

null es el agente que te ayuda a revisar el código que genera la IA. Pulsa `Ctrl+N` y recorre los cambios de un archivo, contándote lo que hizo la IA en cada parte.

<img src="imagenes/capturas/cambios-null.webp" alt="null se ofrece a explicar los cambios de la IA">

O señala las líneas que no entiendes, y te explica solo esas. Después puedes hacerle preguntas. [null, tu guía](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/es/guia/null.md)

<img src="imagenes/capturas/null-explica.webp" alt="null explica las líneas que señaló el usuario">

### Aprende mientras lo usas

¿Qué es un agente? ¿Y un token, una skill o un servidor MCP? Pulsa `Ctrl+H`, elige un tema y null te lo enseña en persona, sobre la pantalla, mientras sigues usando qode.cli. O hazle tu propia pregunta. [La ayuda](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/es/guia/null.md#te-enseña)

<img src="imagenes/capturas/ayuda.webp" alt="La ayuda de null, con los temas que enseña: lo básico, usar qode.cli y ampliar el agente" width="420">

### Tu editor y lazygit, a una tecla

Abre cualquier cambio en Neovim, VS Code, Helix… con `Ctrl+E`, y elige cuál con `/editor`. `Alt+G` abre [lazygit](https://github.com/jesseduffield/lazygit) para los commits, las ramas y el historial. [Tu editor y lazygit](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/es/guia/editor-y-git.md)

| Tu editor | lazygit |
|---|---|
| <img src="imagenes/capturas/editor.webp" alt="El panel para elegir tu editor"> | <img src="imagenes/capturas/lazygit.webp" alt="lazygit abierto desde qode.cli"> |

### Procesos y tareas a la vista

<img src="imagenes/capturas/paneles.webp" alt="Los paneles laterales: estado, cambios, procesos y tareas" width="420">

Los paneles laterales muestran lo que sigue en segundo plano, como un servidor local, y los pasos del plan a medida que se completan. `Alt+S` pausa, reanuda o termina un proceso. [Procesos y tareas](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/es/guia/procesos-y-tareas.md)

### Permisos y modos

`Shift+Tab` cambia cuánta libertad tiene el agente:

| Modo | Qué hace |
|---|---|
| **Plan** | Investiga y propone, sin cambiar nada |
| **Manual** | Pregunta antes de editar o ejecutar comandos |
| **Auto** | Edita el proyecto sin preguntar; por los comandos sigue preguntando |

Los comandos peligrosos, los archivos con claves y todo lo que esté fuera del proyecto siempre preguntan. Es una orientación, no un entorno aislado: revisa lo que apruebas. [Modos y permisos](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/es/guia/modos-y-permisos.md)

### Y al cerrar, un resumen

<img src="imagenes/capturas/despedida.webp" alt="La despedida de null, con el resumen de la sesión" width="720">

Tiempo, herramientas, costo y tokens, y el comando para seguir donde estabas. [Sesiones](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/es/guia/sesiones.md)

## Atajos esenciales

| Tecla | Qué hace |
|---|---|
| `Ctrl+P` | Todos los comandos |
| `Ctrl+K` | Todos los atajos |
| `Ctrl+H` | Ayuda con null |
| `Shift+Tab` | Cambiar de modo |
| `Ctrl+R` | Revisar los cambios |
| `Alt+R` | Sesiones |
| `Esc` | Detener al agente |
| `Ctrl+D` | Salir |

[Todos los atajos](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/es/referencia/atajos.md) · [Todos los comandos](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/es/referencia/comandos.md)

## Documentación

| | |
|---|---|
| [**Primeros pasos**](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/README.es.md#primeros-pasos) | Instalación, primer uso y configuración |
| [**Guía**](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/README.es.md#guía) | Cada parte de qode.cli, con capturas |
| [**Referencia**](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/README.es.md#referencia) | Atajos, comandos y línea de comandos |
| [**El proyecto**](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/README.es.md#el-proyecto) | Cómo funciona y cómo se numeran sus versiones |
| [**Registro de cambios**](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/CHANGELOG.es.md) | Qué cambió en cada versión |

## Hoja de ruta

- Publicar qode.cli como paquete de npm (`npm install -g`).
- Más funciones como extensiones de pi, por ejemplo subagentes.

## Contribuir

Los avisos de errores y las sugerencias son bienvenidos [en GitHub](https://github.com/cesarmiguelvillegasflores/qode.cli/issues). La rama `main` solo contiene lo necesario para usar qode.cli; el desarrollo está en `dev`. Consulta la [guía para contribuir](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/CONTRIBUTING.es.md).

## Créditos

- [pi](https://github.com/earendil-works/pi), de Earendil Works (MIT), sobre el que está construido qode.cli.
- Salvo los dos propios, los temas son adaptaciones de las paletas de Catppuccin, Dracula, Everforest, Gruvbox, Kanagawa, Nord, One Dark, Rosé Pine y Tokyo Night; todo el mérito es de sus autores.

## Licencia

[MIT](LICENSE) © 2026 Cesar Miguel Villegas Flores
