# Side panels and sessions

## Side panels

**Side panels** (`src/extensiones/lateral/`; their frame is shared with the changes view, `src/comun/caja.ts`) are STATS, CHANGES and, only when there are any, PROCESSES and TASKS (`paneles.ts`), in a column of their own on the right, from the top bar to the bottom of the screen. Pi has no columns: `envolver()` makes every child of the TUI (transcript, working status, chat or permission question, footer) draw narrower (`anchoAlLado()`, which must not subtract twice, since some parts render others to measure them), and one non-capturing overlay fills the gap. `lateral` goes after `chat` in `cli.ts`, so that the chat's layers get the width that is left. It relies on pi internals: check it when updating pi.

- The panels start at the top of the column, below the top bar, one right after another, with no empty rows. In STATS each label and its value share a row, aligned; secondary data (counts, shortcuts) goes on the right, in the corner of the panel or of the row.
- They are visible unless the start screen hides the chat (`EVENTO_CHAT`), with at least 114×21 (`hayHueco()`). The folder, branch, model and level are always in the top bar too, which is where the welcome and the lessons point at them; the panel only publishes zones for its sections.
- STATS names the current session (`src/comun/sesion.ts`); a click on it emits `EVENTO_VER_SESIONES`, which `sesiones` answers. A click on the branch emits `EVENTO_LAZYGIT`.
- Changes also takes the keyboard with Alt+A (`TECLA_PANEL_CAMBIOS`): the overlay is focused, and `index.ts` reads the keys with `onTerminalInput`. Any key the list does not use gives the focus back to the chat and goes on, so typing or opening a menu always works. A permission question takes the focus from it.
- Changes (`cambios.ts`) are the uncommitted files (`leerCambios()`), so a commit empties it; without git, the files the agent edited in this session. It marks the agent's ones (successful `edit` and `write` calls in `getBranch()`, compared by real path; what it changes with `bash` cannot be told apart) and shows the 5 most recently modified (`ULTIMOS`); the rest are in the full-screen view. Choosing one emits `EVENTO_VER_CAMBIOS` (`src/comun/archivos.ts`), which `cambios` answers with its diff, or, without changes, by asking the editor to open it (`EVENTO_EDITAR`).
- `reparto.ts` shares the rows: every panel gets its minimum (the four fit in `FILAS_MINIMAS`; a test checks it, so keep it when adding a line to STATS), then a comfortable height, and then they grow from top to bottom. STATS only has the heights of its `DETALLES`; TASKS shows the ones around the current one (`todos.ts`).
- Git is read on `tool_result`, `turn_end`, `agent_end`, `input`, when the editor saves (`EVENTO_GUARDADO`) and every 15 s, one read at a time. The model and the mode are read when drawing, since whoever changes them already redraws.
- Pi does not tell extensions the state of MCP servers or export its `mcp.json` reader. `mcp.ts` reads the names (only names and `enabled`: the file may hold keys) and deduces the state: with registered tools it is connected, with a pending namespace it is connecting. `plugins.ts` asks pi's `DefaultPackageManager`, without installing what is missing.

## Sessions

**Sessions** (`src/extensiones/sesiones/`) is `/qode:sessions`, Alt+R (`TECLA_SESIONES`) or a click on the session in STATS: a centered panel with this project's sessions, the current one first (`Menu`). Enter opens one and Tab renames it in the same overlay (`vista.ts`); an empty name goes back to its first message.

- They come from pi's `SessionManager.list()`, which reads whole files: only when the panel opens. The current one is added by hand, because pi does not save it until the first answer.
- Pi only switches session from a command, so choosing one runs `/qode:sessions <id>` with `pi.sendUserMessage(…, { expandPromptTemplates: true })`, which leaves the draft alone. Switching stops the agent, so `session_before_switch` asks first if it is working, also for `/new`, `/clear` and `/resume`.
- The current session is renamed with `pi.setSessionName()`; another one, like pi's `/resume` does, by appending to its file with `SessionManager.open()`.

## Clear

**Clear** (`src/extensiones/limpiar/`) adds `/clear`, which calls `ctx.newSession()` like pi's `/new`: the chat is emptied, the previous session stays saved and `/resume` returns to it. Like `/new`, it resets the session permissions. It is listed under Suggested in the command menu.

## Farewell

**Farewell** (`src/extensiones/despedida/`) is what stays in the terminal after closing qode with Ctrl+C twice, Ctrl+D or `/quit`: null thanking the user, with the session's data on its right (title, time open, activity, model with cost and tokens, folder and branch) and, below, the command to resume it. Without messages it is only null and the thanks. It relies on pi internals, so check it when updating pi:

- It is written on `session_shutdown` with reason `quit`, straight to the terminal, and only if the TUI has already stopped (`stopped`, not in the public type): pi stops it first on a normal exit, but not on SIGTERM, SIGHUP or a lost terminal, when nothing must be written. It is the last extension in `cli.ts`, after `temas` gives the terminal its colors back; that is why values use the terminal's own text color and only null and the thanks use the theme's (`logo`).
- Pi prints its own `pi --session …` afterwards, which opens pi and not qode. `comandoParaRetomar()` (`retomar.ts`) copies pi's `getResumeArgs()`, which is not exported, with `qode`, and `callarComandoDePi()` replaces `isPersisted()` in that session manager so that pi stays silent. The command is on a line of its own and never cut, so it can be copied.
- In fullscreen mode pi dumps the conversation on exit unless its `fullscreenExitOutput` setting is `resume-hint`. `salida.ts` makes that the default by replacing `SettingsManager.prototype.getFullscreenExitOutput`, without writing `settings.json`: choosing `transcript` in `/settings` still works. In regular mode the conversation is already in the terminal's scrollback and stays.
- `tarjeta.ts` draws `PET` untouched; in a narrow terminal the data goes below it. Time is how long qode has been open, while messages, tools, cost and tokens are the whole session's, also what came before resuming it.
