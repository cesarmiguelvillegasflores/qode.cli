# Tasks and processes

## Tasks

**Tasks** (`src/extensiones/tareas/`) are the steps of the current work: the model writes them with `update_todos` (`replace` starts another list), or they come from an approved plan. `present_plan` takes them as `steps`; on approval `modos` emits `EVENTO_PLAN` and `tareas` turns them into the list, which the model updates with `update_todos` (active outside plan mode, where the steps go in the plan; `modos` tells the mode with `EVENTO_MODO`) and `lateral` draws, told by `EVENTO_TAREAS` (types in `src/comun/tareas.ts`).

- The state lives in the `details` of the tool results, so `lista.ts` rebuilds it, validating it, from the session's current branch on `session_start` and `session_tree`: `/resume`, `/fork` and `/tree` keep it.

## Processes

**Processes** (`src/extensiones/procesos/`) are the commands that keep running after the one that launched them ends, like a local server started with `&`. Pi has no background jobs, so every 2 s it looks for them in `/proc` (Linux only) and tells `lateral` with `EVENTO_PROCESOS`.

- `marca.ts` recognizes them by their environment, which survives `&`, `nohup` and `setsid`: `QODE_PROCESO` (the qode that launched it and its project) in everything qode runs, plus `PI_SESSION_ID`, which pi sets in the agent's `bash`, or `QODE_COMANDO`, which `user_bash` puts in the environment of `!` commands (not with `export` inside, which would leave their own shell out). Without the second it is something pi runs by itself, like a clipboard helper.
- `lista.ts` leaves out those that still descend from their qode (their command has not ended) and shows one row per process tree. Those left by a closed qode in the same project are shown too.
- A guideline in the system prompt tells the model to run servers in the background: `bash` would wait for them forever.
- `/qode:processes`, Alt+S (`TECLA_PROCESOS`) or a click on the panel (`EVENTO_VER_PROCESOS`) opens `vista.ts`, where Enter pauses or resumes the chosen one and X, twice, ends it. `control.ts` signals the whole tree: `SIGSTOP`, `SIGCONT`, or `SIGTERM` and, after 3 s, `SIGKILL`. It reads `/proc` again before each action and compares the start time, so a reused pid is never signaled. A paused server keeps its port.
- What the user did is told to the model with the next message, so that it does not count on a server that no longer answers.
