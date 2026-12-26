[Documentation](../../README.md) › Guide · [Español](../../es/guia/procesos-y-tareas.md)

# Processes and tasks

<img src="../../../assets/screenshots/panels.webp" alt="The PROCESSES and TASKS panels, below STATS and CHANGES" width="420">

## Processes

The PROCESSES panel shows the commands of this project that keep running in the background, such as a local server, and for how long. It includes the ones left by a qode.cli you already closed.

`Alt+S`, `/qode:processes` or a click on one opens the panel to manage them:

| Key | What it does |
|---|---|
| `↑` `↓` | Choose one |
| `Enter` | Pause it or, if it is paused, resume it |
| `X`, twice | End it for good, with everything it launched |
| `Esc` | Close |

- **Paused**, a server stops answering but keeps its port and its memory. Resumed, it carries on where it was.
- **To end one**, qode.cli asks it to close and, if it has not done so in 3 seconds, forces it.
- **The agent finds out** with your next message, so it does not count on a server you closed.

### Commands the agent does not wait for

For something slow, such as a test suite, a build or waiting for CI, the agent can launch it and carry on with something else. When it ends, qode.cli tells the agent by itself, with the result and the last lines of output, **even if the agent had already finished and you have not typed anything**. It also works with a server: the agent finds out if it crashes.

- It asks for the same permission as any other command.
- It appears in the PROCESSES panel, where you can pause or end it. If you end it, the agent is told without being woken up.
- `Esc` stops the agent, not the command.
- After `/new`, `/resume` or `/fork` it keeps running, but it no longer tells: that conversation is closed.
- Closing qode.cli ends it.
- Each notice makes the model work and uses tokens.

It needs an interface: with `-p` the agent waits for its commands.

### On each system

- **Linux**: everything above.
- **macOS**: the system hides information about its own programs, so a command made only of them, such as `sleep 100 &`, does not appear.
- **Windows**: ending a process always forces it, because Windows cannot ask a console program to close. qode.cli keeps a PowerShell open to look at the processes.

## Tasks

In work with several steps, with or without a plan, the agent writes them down and ticks them off as it goes. The steps of a plan you approve in [plan mode](modes-and-permissions.md#plan-mode) go there too.

In a [large task](workflow.md#large-tasks) the panel shows the tasks of its [task document](workflow.md#the-task-document).

---

← [Your editor and lazygit](editor-and-git.md) · [Customization](customization.md) →
