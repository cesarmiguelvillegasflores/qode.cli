[Documentation](../../README.md) › Guide · [Español](../../es/guia/sesiones.md)

# Sessions

Each conversation is a session, saved automatically for the folder you opened qode.cli in.

| To | Use |
|---|---|
| See, open or rename the sessions of this project | `Alt+R`, `/qode:sessions` or a click on the session in STATS |
| Start an empty chat (the previous one stays saved) | `/clear` |
| Go back to a previous session | `/resume` |
| Continue the last one when starting | `qode -c` |
| Open a specific one | `qode --session <id>` |

The panel lists the sessions of the whole project, also those of its [worktrees](workflow.md), with their branch next to the date. Enter opens the chosen session, moving to its folder if it is another one, and `Tab` renames it. Deleting a worktree does not delete its sessions: they are still listed, marked as deleted, and opening one goes on with it in the main folder. `/resume` only starts with those of the current folder: `Tab` there shows all of them. If the agent is working, qode.cli asks before stopping it to change sessions.

Permissions given "for this session" and the mode do not pass to another one: every session starts in auto.

## Several at once

To work on several tasks at the same time, open one qode.cli for each. Every large task goes in its own [worktree](workflow.md), so they do not step on each other.

With two or more sessions of the project open, the column on the right shows **SESSIONS**: each one with its branch, its title and a circle.

| Circle | The session |
|---|---|
| `○` | has nothing to do |
| `●` | is working |
| `●` in the warning color | needs you: a permission, a question, or a turn that failed |

The panel also has the key to see agents and subagents, `Alt+W`. It needs room: in a short terminal it gives way to the other panels, and `Alt+R` shows the same circles.

**New session in parallel**, in `Alt+R`, opens another one in the project's main folder. Inside [tmux](https://github.com/tmux/tmux) it opens it in a new window, and clicking a session in the panel, or choosing it in `Alt+R`, takes you to it. Without tmux, and on Windows, qode.cli tells you where that session is or what to run. A session open elsewhere is never opened a second time.

Before committing in a folder where another session is open, qode.cli says so, and it does not delete a worktree with a session in it.

## The farewell

When you close qode.cli with `Ctrl+D`, null says goodbye with what you did (time, messages, tools, model, cost and tokens) and the command to resume the session.

![null's farewell, with the summary of the session and the command to resume it](../../../assets/screenshots/farewell.webp)

To have the conversation left in your terminal instead, set the fullscreen exit output to `transcript` in `/settings`.

---

← [The interface](interface.md) · [Modes and permissions](modes-and-permissions.md) →
