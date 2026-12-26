[Documentación](../../README.es.md) › Guía · [English](../../en/guide/null.md)

# null, tu guía

null es la mascota de qode.cli. Te acompaña al lado del chat, pero sobre todo explica: la aplicación, y el código que escribe la IA.

## Explica los cambios de la IA

En [los cambios](cambios.md), null se ofrece a ayudarte a revisar lo que hizo la IA.

![null, en la vista de cambios, se ofrece a explicar cualquier cambio de la IA](../../../assets/screenshots/changes-null.webp)

- **Un archivo entero**: elígelo y pulsa `Ctrl+N`. null recorre sus cambios, nube a nube.
- **Solo una parte**: señala unas líneas, con `Shift` o el ratón, y pulsa `Ctrl+N`.

![null explica las líneas que señaló el usuario](../../../assets/screenshots/null-explains.webp)

| Tecla | Qué hace |
|---|---|
| `Enter` | Seguir |
| `←` | Volver |
| `P`, al final | Hacerle una pregunta sobre el cambio |
| `Esc` | Terminar |

Usa tu modelo actual, aparte de la conversación: no interrumpe al agente ni ocupa su contexto. Mientras qode.cli está abierto recuerda lo que explicó, así que volver a verlo no gasta tokens, salvo que el archivo cambie.

## Te enseña

`Ctrl+H` o `/help` abre la ayuda: elige un tema y null te lo enseña en persona, sobre la pantalla, mientras sigues usando qode.cli. No hace falta saber nada de IA para empezar.

<img src="../../../assets/screenshots/help.webp" alt="La ayuda de null, con los temas que enseña y el buscador" width="420">

| Grupo | Qué aprendes |
|---|---|
| **Lo básico** | Qué es un agente, un modelo y un proveedor, los tokens y la ventana de contexto, y el nivel de razonamiento |
| **Usar qode.cli** | Herramientas y permisos, sesiones, compactar, comandos y atajos, y el [flujo de trabajo](flujo-de-trabajo.md) |
| **Ampliar el agente** | Skills, servidores MCP, plantillas de prompt, extensiones, y `AGENTS.md` y `CLAUDE.md` |
| **Otra cosa** | Tu propia pregunta sobre pi y qode.cli, que responde tu modelo actual |

Escribe para buscar un tema. `/help tema` lo abre directamente.

`/welcome` hace que null vuelva a explicar toda la pantalla, como la primera vez.

## Muestra qué hace el agente

Al lado del chat, null representa si el agente está pensando, explorando, construyendo, ejecutando o conectando. Y al cerrar, [se despide](sesiones.md#la-despedida).

---

← [Revisar los cambios](cambios.md) · [Tu editor y lazygit](editor-y-git.md) →
