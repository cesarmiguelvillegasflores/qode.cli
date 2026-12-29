[Documentación](../../README.es.md) › Referencia · [English](../../en/reference/shortcuts.md)

# Atajos de teclado

`Ctrl+K` los muestra todos dentro de qode.cli, también los de pi, con las teclas que tengas configuradas.

| Tecla | Qué hace | Comando |
|---|---|---|
| `Ctrl+P` | Menú de comandos | |
| `Ctrl+K`, `F1` | Panel de atajos | `/hotkeys` |
| `Ctrl+H` | Ayuda con null | `/help [tema]` |
| `Shift+Tab` | Cambiar de modo: manual, auto o plan | `/mode` |
| `Shift+↑`, `Shift+↓` | Subir o bajar el nivel de razonamiento | `/thinking` |
| `Ctrl+R` | Revisar y editar los cambios sin confirmar | `/qode:changes` |
| `Alt+A` | Elegir un cambio en el panel CAMBIOS | `/qode:changes-panel` |
| `Alt+S` | Pausar, reanudar o terminar los procesos en segundo plano | `/qode:processes` |
| `Alt+W` | La pantalla de subagentes | `/qode:agents` |
| `Alt+G` | Abrir lazygit | `/lazygit` |
| `Alt+R` | Abrir o renombrar una sesión | `/qode:sessions` |
| `↑`, `↓` | Recuperar lo que escribiste antes, también en las otras sesiones del proyecto | |
| `Ctrl+G` | Escribir el mensaje en tu editor | |
| `Ctrl+V` | Pegar una imagen copiada | |
| `Alt+M` | [Dictar](../guia/personalizacion.md#dictado-por-voz) con la voz; otra vez para terminar | `/qode:voice` |
| `Alt+H` | Leer la [documentación](../../README.es.md) dentro de qode.cli | `/qode:docs` |
| `Alt+E` | [Skills](../aprender/skills.md), [servidores MCP](../aprender/mcp.md) y [plugins](../aprender/extensiones.md); `Tab` cambia entre ellos | `/qode:addons` |
| `Esc` | Detener al agente | |
| `Ctrl+D` | Salir | `/quit` |

Mientras qode.cli te pregunta algo, pregunta abajo en el chat, y los atajos de cambios, lazygit, skills y MCP, agentes, procesos y documentación siguen funcionando: miras, cierras con `Esc` y la pregunta sigue ahí.

Los que solo funcionan en una vista están en su página: [los cambios](../guia/cambios.md), [null](../guia/null.md) y [los procesos](../guia/procesos-y-tareas.md).

Al principio de un mensaje, `/` ejecuta un comando, `!` ejecuta algo en la terminal y `!!` lo hace sin contárselo al modelo.

> [!TIP]
> Si `Ctrl+H` borra en vez de abrir la ayuda, tu terminal envía el mismo código para las dos cosas. Usa `/help`.

---

← [Personalización](../guia/personalizacion.md) · [Comandos](comandos.md) →
