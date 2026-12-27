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

## The farewell

When you close qode.cli with `Ctrl+D`, null says goodbye with what you did (time, messages, tools, model, cost and tokens) and the command to resume the session.

![null's farewell, with the summary of the session and the command to resume it](../../../assets/screenshots/farewell.webp)

To have the conversation left in your terminal instead, set the fullscreen exit output to `transcript` in `/settings`.

---

← [The interface](interface.md) · [Modes and permissions](modes-and-permissions.md) →
