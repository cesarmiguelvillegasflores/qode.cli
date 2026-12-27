[Documentation](../../README.md) › Guide · [Español](../../es/guia/null.md)

# null, your guide

null is qode.cli's pet. It keeps you company beside the chat, but above all it explains: the application, and the code the AI writes.

## It explains the AI's changes

In [the changes](changes.md), null offers to help you review what the AI did.

![null, in the changes view, offers to explain any change of the AI](../../../assets/screenshots/changes-null.webp)

- **A whole file**: choose it and press `Ctrl+N`. null goes through its changes, one balloon at a time.
- **Just a part**: select some lines, with `Shift` or the mouse, and press `Ctrl+N`.

![null points at a line the AI added and explains it](../../../assets/screenshots/null-explains.webp)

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
| **Using qode.cli** | Tools and permissions, sessions, compacting, commands and shortcuts, the [qode workflow](#the-qode-workflow), and the [documentation](../../README.md) |
| **Extending the agent** | [Skills, MCP servers, extensions and packages](#skills-mcp-and-extensions), prompt templates, and `AGENTS.md` |
| **Something else** | Your own question about pi and qode.cli, which your current model answers |

Type to search for a topic, also one inside a list. `/help topic` opens it directly.

### The qode workflow

This entry opens a list of its own; Esc or «Back» return.

| Entry | What it gives you |
|---|---|
| **ODD (Organic Driven Development)**, **Subagents**, **Models and profiles**, **RDD**, **Pull requests** | A lesson on each part of the [workflow](workflow.md) |
| **The guides the AI follows** | What the model is told, to read in your language. Read only |
| **My rules** | Opens [your own rules](workflow.md#your-own-rules) in the editor |
| **What is ODD** | The [page](../learn/odd.md), in the documentation screen |

`/help guides` and `/help my-rules` go straight there.

### Skills, MCP and extensions

**Skills**, **MCP servers** and **Extensions and packages** each open a list:

| Entry | What it gives you |
|---|---|
| **Read in the documentation** | What it is, how to install or add one, and for skills how to create one and their parts, in the documentation screen |
| **With null** | The lesson that teaches it by doing |
| **See and manage yours** | The screen of `Alt+E`, on yours |

`/welcome` makes null explain the whole screen again, as the first time.

## It shows what the agent is doing

Beside the chat, null acts out whether the agent is thinking, exploring, building, running or connecting. And when you close, it [says goodbye](sessions.md#the-farewell).

---

← [Review changes](changes.md) · [Your editor and lazygit](editor-and-git.md) →
