[Documentación](../../README.es.md) › Guía · [English](../../en/guide/null.md)

# null, tu guía

null es la mascota de qode.cli. Te acompaña al lado del chat, pero sobre todo explica: la aplicación, y el código que escribe la IA.

## Explica los cambios de la IA

En [los cambios](cambios.md), null se ofrece a ayudarte a revisar lo que hizo la IA.

![null, en la vista de cambios, se ofrece a explicar cualquier cambio de la IA](../../../imagenes/capturas/cambios-null.webp)

- **Un archivo entero**: elígelo y pulsa `Ctrl+N`. null recorre sus cambios, nube a nube.
- **Solo una parte**: señala unas líneas, con `Shift` o el ratón, y pulsa `Ctrl+N`.

![null explica las líneas que señaló el usuario](../../../imagenes/capturas/null-explica.webp)

| Tecla | Qué hace |
|---|---|
| `Enter` | Seguir |
| `←` | Volver |
| `P`, al final | Hacerle una pregunta sobre el cambio |
| `Esc` | Terminar |

Usa tu modelo actual, aparte de la conversación: no interrumpe al agente ni ocupa su contexto. Mientras qode.cli está abierto recuerda lo que explicó, así que volver a verlo no gasta tokens, salvo que el archivo cambie.

## Te enseña a usar qode.cli

- **Ayuda** (`Ctrl+H` o `/help`): elige un tema y null te lo enseña en persona mientras sigues usando qode.cli, o haz a tu modelo una pregunta libre sobre pi y qode.cli.
- **Bienvenida** (`/welcome`): null vuelve a explicar toda la pantalla.

## Muestra qué hace el agente

Al lado del chat, null representa si el agente está pensando, explorando, construyendo, ejecutando o conectando. Y al cerrar, [se despide](sesiones.md#la-despedida).

---

← [Revisar los cambios](cambios.md) · [Tu editor y lazygit](editor-y-git.md) →
