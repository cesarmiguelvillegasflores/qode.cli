[Documentación](../../README.es.md) › Guía · [English](../../en/guide/interface.md)

# La interfaz

![Una sesión con mensajes, con los paneles laterales a la derecha](../../../assets/screenshots/session.webp)

## Barra superior

A la izquierda: carpeta, rama, modelo y nivel de razonamiento. A la derecha, lo que llevas consumido: contexto, costo, velocidad de respuesta (tokens por segundo) y el uso de tu plan con cuándo se reinicia (Anthropic, ChatGPT/Codex y OpenRouter).

## Paneles laterales

<img src="../../../assets/screenshots/panels.webp" alt="Los paneles ESTADO, CAMBIOS, PROCESOS y TAREAS" width="420">

- **ESTADO**: proyecto, ruta (si la terminal es alta), rama, modelo, el [perfil](flujo-de-trabajo.md#un-modelo-para-cada-rol) en uso (Calidad, Equilibrado, Ahorro o el tuyo, y de dónde sale), modo, sesión y, aparte, servidores MCP y plugins (`●` listo, `◐` conectando, `○` no disponible): los tres primeros de cada uno, y `Alt+E` o un clic abre la pantalla con todos y las skills. Un clic en la rama abre lazygit, y en la sesión, las sesiones.
- **CAMBIOS**: los últimos 5 archivos cambiados y sin confirmar, con `✦` en los que el agente editó en esta sesión. Consulta [Revisar los cambios](cambios.md).
- **PROCESOS**: lo que sigue en marcha en segundo plano. Solo aparece cuando hay algo. Consulta [Procesos y tareas](procesos-y-tareas.md).
- **TAREAS**: los pasos del trabajo en curso. Solo aparece cuando hay pasos.

Necesitan una terminal de al menos 114 columnas y 21 filas.

## Chat

null está al lado del chat. El borde del chat dice qué hace el agente (pensar, explorar, construir, ejecutar o conectar) y null lo representa.

- `Ctrl+V` pega una imagen copiada: sale como `[Imagen 1]`, su miniatura aparece sobre el chat y se envía con tu mensaje. Las terminales sin los gráficos de kitty muestran su número y tamaño en vez de la imagen.
- `Ctrl+G` abre tu mensaje en [tu editor](editor-y-git.md).
- `!` al principio ejecuta tú mismo un comando; `!!` hace lo mismo sin contárselo al modelo.
- `Esc` detiene al agente.

## Menús

- **Menú de comandos** (`Ctrl+P`) y **panel de atajos** (`Ctrl+K` o `F1`): todo lo que puedes hacer, con búsqueda y ejecutable desde la lista.
- `/settings`, `/model`, `/resume`, `/mcp`… se abren en el centro, sobre la conversación.

---

← [Configuración y datos](../primeros-pasos/configuracion.md) · [Sesiones](sesiones.md) →
