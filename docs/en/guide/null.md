[Documentation](../../README.md) › Guide · [Español](../../es/guia/null.md)

# null, your guide

null is qode.cli's pet. It keeps you company beside the chat, but above all it explains: the application, and the code the AI writes.

## It explains the AI's changes

In [the changes](changes.md), null offers to help you review what the AI did.

![null, in the changes view, offers to explain any change of the AI](../../../imagenes/capturas/cambios-null.webp)

- **A whole file**: choose it and press `Ctrl+N`. null goes through its changes, one balloon at a time.
- **Just a part**: select some lines, with `Shift` or the mouse, and press `Ctrl+N`.

![null explains the lines the user selected](../../../imagenes/capturas/null-explica.webp)

| Key | What it does |
|---|---|
| `Enter` | Go on |
| `←` | Go back |
| `P`, at the end | Ask it a question about the change |
| `Esc` | Finish |

It uses your current model, apart from the conversation: it does not interrupt the agent or fill its context. While qode.cli is open it remembers what it explained, so seeing it again uses no tokens unless the file changes.

## It teaches you qode.cli

- **Help** (`Ctrl+H` or `/help`): pick a topic and null teaches it in person while you keep using qode.cli, or ask your model a free question about pi and qode.cli.
- **Welcome** (`/welcome`): null explains the whole screen again.

## It shows what the agent is doing

Beside the chat, null acts out whether the agent is thinking, exploring, building, running or connecting. And when you close, it [says goodbye](sessions.md#the-farewell).

---

← [Review changes](changes.md) · [Your editor and lazygit](editor-and-git.md) →
