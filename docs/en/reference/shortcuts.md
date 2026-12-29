[Documentation](../../README.md) › Reference · [Español](../../es/referencia/atajos.md)

# Keyboard shortcuts

`Ctrl+K` shows them all inside qode.cli, including pi's, with the keys you have configured.

| Key | What it does | Command |
|---|---|---|
| `Ctrl+P` | Command menu | |
| `Ctrl+K`, `F1` | Shortcuts panel | `/hotkeys` |
| `Ctrl+H` | Help with null | `/help [topic]` |
| `Shift+Tab` | Switch mode: manual, auto or plan | `/mode` |
| `Shift+↑`, `Shift+↓` | Raise or lower the thinking level | `/thinking` |
| `Ctrl+R` | Review and edit uncommitted changes | `/qode:changes` |
| `Alt+A` | Choose a change in the CHANGES panel | `/qode:changes-panel` |
| `Alt+S` | Pause, resume or end the background processes | `/qode:processes` |
| `Alt+W` | The subagents screen | `/qode:agents` |
| `Alt+G` | Open lazygit | `/lazygit` |
| `Alt+R` | Open or rename a session | `/qode:sessions` |
| `↑`, `↓` | Recall what you wrote before, also in the project's other sessions | |
| `Ctrl+G` | Write the message in your editor | |
| `Ctrl+V` | Paste a copied image | |
| `Alt+M` | [Dictate](../guide/customization.md#voice-dictation) with your voice; again to finish | `/qode:voice` |
| `Alt+H` | Read the [documentation](../../README.md) inside qode.cli | `/qode:docs` |
| `Alt+E` | [Skills](../learn/skills.md), [MCP servers](../learn/mcp.md) and [plugins](../learn/extensions.md); `Tab` switches between them | `/qode:addons` |
| `Esc` | Stop the agent | |
| `Ctrl+D` | Exit | `/quit` |

While qode.cli is asking you something, it asks at the bottom of the chat, and the keys for changes, lazygit, skills and MCP, agents, processes and documentation still work: look, close with `Esc`, and the question is still there.

The ones that only work in a view are on its page: [the changes](../guide/changes.md), [null](../guide/null.md) and [the processes](../guide/processes-and-tasks.md).

At the start of a message, `/` runs a command, `!` runs something in the terminal and `!!` does so without telling the model.

> [!TIP]
> If `Ctrl+H` deletes instead of opening the help, your terminal sends the same code for both. Use `/help`.

---

← [Customization](../guide/customization.md) · [Commands](commands.md) →
