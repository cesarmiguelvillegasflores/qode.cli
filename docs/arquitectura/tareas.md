# Tasks and processes

## Tasks

**Tasks** (`src/extensiones/tareas/`) are the steps of the current work: the model writes them with `update_todos` (`replace` starts another list), or they come from an approved plan. `present_plan` takes them as `steps`; on approval `modos` emits `EVENTO_PLAN` and `tareas` turns them into the list, which the model updates with `update_todos` (active outside plan mode, where the steps go in the plan; `modos` tells the mode with `EVENTO_MODO`) and `lateral` draws, told by `EVENTO_TAREAS` (types in `src/comun/tareas.ts`).

- The state lives in the `details` of the tool results, so `lista.ts` rebuilds it, validating it, from the session's current branch on `session_start` and `session_tree`: `/resume`, `/fork` and `/tree` keep it.

## Processes

**Processes** (`src/extensiones/procesos/`) are the commands that keep running after the one that launched them ends, like a local server started with `&`. Pi has no background jobs, so every 2 s it looks for them among all the processes and tells `lateral` with `EVENTO_PROCESOS`.

- `marca.ts` recognizes them by their environment, which survives `&`, `nohup` and `setsid`: `QODE_PROCESO` (the qode that launched it and its project) in everything qode runs, plus `PI_SESSION_ID`, which pi sets in the agent's `bash`, or `QODE_COMANDO`, which `user_bash` puts in the environment of `!` commands (not with `export` inside, which would leave their own shell out). Without the second it is something pi runs by itself, like a clipboard helper.
- `sistemas/` holds what each operating system does its own way, behind the `Sistema` interface: list the processes, read the marks and the command lines, and pause, resume or end one. Nothing outside it asks which system it is.
  - `linux.ts` reads `/proc`.
  - `macos.ts` runs `ps`. macOS hides the environment of its own programs (`/bin/bash`, `/bin/sleep`), so `lista.ts` also takes in the process group and the children of a marked process. A command made only of those programs is not seen.
  - `windows.ts` keeps one PowerShell open (`windows.ps1`, C# compiled at start), because starting it for every reading would be slow. It reads the environment from the process itself, returns only qode's variables, and pauses with `NtSuspendProcess`. Windows cannot ask a console program to close, so ending one always forces it.
- `lista.ts` leaves out those that still descend from their qode (their command has not ended) and shows one row per process tree. Those left by a closed qode in the same project are shown too.
- A guideline in the system prompt tells the model to run servers in the background: `bash` would wait for them forever.
- `/qode:processes`, Alt+S (`TECLA_PROCESOS`) or a click on the panel (`EVENTO_VER_PROCESOS`) opens `vista.ts`, where Enter pauses or resumes the chosen one and X, twice, ends it. `control.ts` signals the whole tree: `SIGSTOP`, `SIGCONT`, or `SIGTERM` and, after 3 s, `SIGKILL`. It reads the processes again before each action and compares the start time, so a reused pid is never signaled. A paused server keeps its port.
- What the user did is told to the model with the next message, so that it does not count on a server that no longer answers.

## Background jobs

`bash_background` runs a command without waiting for it and tells the model when it ends. It lives in `procesos/` because a job is a background process: it shows in the same panel and is paused and ended there.

- `trabajos.ts` runs it with pi's `createLocalBashOperations()` (the same shell, process group and tree kill as `bash`, with the `shellPath` and `shellCommandPrefix` settings), keeps the end of the output in memory and all of it in a file only the user can read, under the temporary directory. `trabajos` lives outside the extension function, so jobs survive `/reload`, `/new` and `/resume`; only a reload keeps them notifying, since the other two close the conversation that asked. `quit` ends them and removes their output.
- A job is a child of qode, which `lista.ts` would take for a command that has not ended: `QODE_TRABAJO` in its environment says otherwise. `marcar()` deletes it, so a qode launched by a job does not pass it on.
- `entrega.ts` is why sending the notice is not just `pi.sendMessage()`. It is sent with `triggerTurn`, which wakes an idle agent, and `deliverAs: "steer"`. Esc empties pi's queues, custom messages included, so it is kept until `message_start` shows it arrived and, if the run was aborted, sent again without waking. During a compaction (idle, yet `ctx.isIdle()` false) it waits, since a turn cannot start.
- A job the user ends from the panel does not wake the agent, and is not also listed in the next message's note about what the user did.
- Pi sends a custom message to the model with the user role, so the notice says it is not the user and prefixes every line of the output, which cannot pass for the rest.
- The tool is removed without an interface (nobody to tell), without `bash` (`--exclude-tools bash` must not leave another way to run commands) and when another extension replaces `bash`, since its sandbox or remote shell would be bypassed. Another extension's `tool_call` gate that only looks at `bash` does not see it.
- To check with a real session, register `fauxProvider()` from `@earendil-works/pi-ai` in an extension given with `-e`, with responses that call the tool.
