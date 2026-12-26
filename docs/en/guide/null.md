[Documentation](../../README.md) › Guide · [Español](../../es/guia/null.md)

# null, your guide

null is qode.cli's pet. It keeps you company beside the chat, but above all it explains: the application, and the code the AI writes.

## It explains the AI's changes

In [the changes](changes.md), null offers to help you review what the AI did.

![null, in the changes view, offers to explain any change of the AI](../../../assets/screenshots/changes-null.webp)

- **A whole file**: choose it and press `Ctrl+N`. null goes through its changes, one balloon at a time.
- **Just a part**: select some lines, with `Shift` or the mouse, and press `Ctrl+N`.

![null explains the lines the user selected](../../../assets/screenshots/null-explains.webp)

| Key | What it does |
|---|---|
| `Enter` | Go on |
| `←` | Go back |
| `P`, at the end | Ask it a question about the change |
| `Esc` | Finish |

It uses your current model, apart from the conversation: it does not interrupt the agent or fill its context. While qode.cli is open it remembers what it explained, so seeing it again uses no tokens unless the file changes.

## It teaches you

`Ctrl+H` or `/help` opens the help: choose a topic and null teaches it to you in person, on the screen, while you keep using qode.cli. You don't need to know anything about AI to start.

<img src="../../../assets/screenshots/help.webp" alt="null's help, with the topics it teaches and the search box" width="420">

| Group | What you learn |
|---|---|
| **Basics** | What an agent, a model and a provider are, tokens and the context window, and the thinking level |
| **Using qode.cli** | Tools and permissions, sessions, compacting, commands and shortcuts, and the [workflow](workflow.md) |
| **Extending the agent** | Skills, MCP servers, prompt templates, extensions, and `AGENTS.md` and `CLAUDE.md` |
| **Something else** | Your own question about pi and qode.cli, which your current model answers |

Type to search for a topic. `/help topic` opens it directly.

`/welcome` makes null explain the whole screen again, as the first time.

## It shows what the agent is doing

Beside the chat, null acts out whether the agent is thinking, exploring, building, running or connecting. And when you close, it [says goodbye](sessions.md#the-farewell).

---

← [Review changes](changes.md) · [Your editor and lazygit](editor-and-git.md) →
