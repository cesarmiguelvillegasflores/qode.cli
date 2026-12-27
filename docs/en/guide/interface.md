[Documentation](../../README.md) › Guide · [Español](../../es/guia/interfaz.md)

# The interface

![A session with messages, with the side panels on the right](../../../assets/screenshots/session.webp)

## Top bar

On the left: folder, branch, model and thinking level. On the right, what you have consumed: context, cost, answer speed (tokens per second) and your plan's usage with when it resets (Anthropic, ChatGPT/Codex and OpenRouter).

## Side panels

<img src="../../../assets/screenshots/panels.webp" alt="The STATS, CHANGES, PROCESSES and TASKS panels" width="420">

- **STATS**: project, path (on a tall enough terminal), branch, model, the [profile](workflow.md#models-for-each-role) in use (Quality, Balanced, Saving or your own, and where it comes from), mode, session and, apart, MCP servers and plugins (`●` ready, `◐` connecting, `○` unavailable): the first three of each, and `Alt+E` or a click opens the screen with all of them and the skills. A click on the branch opens lazygit, and on the session, the sessions.
- **CHANGES**: the last 5 files changed and not yet committed, with `✦` on the ones the agent edited in this session. See [Review changes](changes.md).
- **PROCESSES**: what keeps running in the background. It only appears while there is something. See [Processes and tasks](processes-and-tasks.md).
- **TASKS**: the steps of the current work. It only appears while there are steps.

They need a terminal of at least 114 columns and 21 rows.

## Chat

null sits beside the chat. The chat's border says what the agent is doing (thinking, exploring, building, running or connecting) and null acts it out.

- `Ctrl+V` pastes a copied image: it shows as `[Image 1]`, its thumbnail appears above the chat and it is sent with your message. Terminals without kitty graphics show its number and size instead of the picture.
- `Ctrl+G` opens your message in [your editor](editor-and-git.md).
- `!` at the start runs a command yourself; `!!` does the same without telling the model.
- `Esc` stops the agent.

## Menus

- **Command menu** (`Ctrl+P`) and **shortcuts panel** (`Ctrl+K` or `F1`): everything you can do, searchable and runnable from the list.
- `/settings`, `/model`, `/resume`, `/mcp`… open in the center, over the conversation.

---

← [Configuration and data](../getting-started/configuration.md) · [Sessions](sessions.md) →
