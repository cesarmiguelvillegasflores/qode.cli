[Documentación](../../README.es.md) › Guía · [English](../../en/guide/null.md)

# null, tu guía

null es la mascota de qode.cli. Te acompaña al lado del chat, pero sobre todo explica: la aplicación, y el código que escribe la IA.

## Explica los cambios de la IA

En [los cambios](cambios.md), null se ofrece a ayudarte a revisar lo que hizo la IA.

![null, en la vista de cambios, se ofrece a explicar cualquier cambio de la IA](../../../assets/screenshots/changes-null.webp)

- **Un archivo entero**: elígelo y pulsa `Ctrl+N`. null recorre sus cambios, nube a nube.
- **Solo una parte**: señala unas líneas, con `Shift` o el ratón, y pulsa `Ctrl+N`.

![null señala una línea que añadió la IA y la explica](../../../assets/screenshots/null-explains.webp)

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
| **Usar qode.cli** | Herramientas y permisos, sesiones, compactar, comandos y atajos, el [flujo de trabajo con qode](#flujo-de-trabajo-con-qode) y la [documentación](../../README.es.md) |
| **Ampliar el agente** | [Skills, servidores MCP, extensiones y paquetes](#skills-mcp-y-extensiones), plantillas de prompt y `AGENTS.md` |
| **Otra cosa** | Tu propia pregunta sobre pi y qode.cli, que responde tu modelo actual |

Escribe para buscar un tema, también uno que esté dentro de una lista. `/help tema` lo abre directamente.

### Flujo de trabajo con qode

Esta entrada abre su propia lista; con Esc o «Volver» regresas.

| Entrada | Qué te da |
|---|---|
| **ODD (Organic Driven Development)**, **Subagentes**, **Modelos y perfiles**, **RDD**, **Pull requests** | Una lección sobre cada parte del [flujo de trabajo](flujo-de-trabajo.md) |
| **Las guías que sigue la IA** | Lo que se le dice al modelo, para leerlo en tu idioma. Solo lectura |
| **Mis reglas** | Abre [tus propias reglas](flujo-de-trabajo.md#tus-propias-reglas) en el editor |
| **Qué es ODD** | La [página](../aprender/odd.md), en la pantalla de documentación |

`/help guides` y `/help my-rules` van directos.

### Skills, MCP y extensiones

**Skills**, **Servidores MCP** y **Extensiones y paquetes** abren cada una su lista:

| Entrada | Qué te da |
|---|---|
| **Leer en la documentación** | Qué es, cómo instalarlo o añadirlo y, en las skills, cómo crear una y sus partes, en la pantalla de documentación |
| **Con null** | La lección que lo enseña con la práctica |
| **Ver y gestionar** | La pantalla de `Alt+E`, en lo tuyo |

`/welcome` hace que null vuelva a explicar toda la pantalla, como la primera vez.

## Muestra qué hace el agente

Al lado del chat, null representa si el agente está pensando, explorando, construyendo, ejecutando o conectando. Y al cerrar, [se despide](sesiones.md#la-despedida).

---

← [Revisar los cambios](cambios.md) · [Tu editor y lazygit](editor-y-git.md) →
