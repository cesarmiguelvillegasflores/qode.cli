# Side panels and sessions

## Side panels

**Side panels** (`src/extensions/sidebar/`; their frame is shared with the changes view, `src/shared/box.ts`) are STATS, CHANGES and, only when there are any, SESSIONS (with another one of the project open), PROCESSES, SUBAGENTS and TASKS (`panels.ts`), in a column of their own on the right, from the top bar to the bottom of the screen. Pi has no columns: `wrapMethod()` makes every child of the TUI (transcript, working status, chat or permission question, footer) draw narrower (`widthBeside()`, which must not subtract twice, since some parts render others to measure them), and one non-capturing overlay fills the gap. `sidebar` goes after `chat` in `cli.ts`, so that the chat's layers get the width that is left. It relies on pi internals: check it when updating pi.

- The panels start at the top of the column, below the top bar, one right after another, with no empty rows. In STATS each label and its value share a row, aligned; secondary data (counts, shortcuts) goes on the right, in the corner of the panel or of the row.
- They are visible unless the start screen hides the chat (`CHAT_EVENT`), with at least 114×21 (`hasRoom()`). The folder, branch, model and level are always in the top bar too, which is where the welcome and the lessons point at them; the panel only publishes zones for its sections.
- STATS names the profile in force, which `profiles` tells on `PROFILE_EVENT` (a recommended one if it is still equal to what would be recommended, `nameOf()`; otherwise the user's). In its short form the path gives way to it.
- STATS names the current session (`src/shared/session.ts`); a click on it emits `SHOW_SESSIONS_EVENT`, which `sessions` answers. A click on the branch emits `LAZYGIT_EVENT`. MCP and plugins show the first three of each, named as the screen of plugins names them; `ADDONS_KEY` is once, beside MCP, for both, and a click on them emits `ADDONS_EVENT`.
- Changes also takes the keyboard with Alt+A (`CHANGES_PANEL_KEY`): the overlay is focused, and `index.ts` reads the keys with `onTerminalInput`. Any key the list does not use gives the focus back to the chat and goes on, so typing or opening a menu always works. A permission question takes the focus from it.
- Changes (`changes.ts`) are the uncommitted files (`readChanges()`), so a commit empties it; without git, the files the agent edited in this session. It marks the agent's ones (successful `edit` and `write` calls in `getBranch()`, compared by real path; what it changes with `bash` cannot be told apart) and shows the 5 most recently modified (`LAST`); the rest are in the full-screen view. Choosing one emits `SHOW_CHANGES_EVENT` (`src/shared/files.ts`), which `changes` answers with its diff, or, without changes, by asking the editor to open it (`EDIT_EVENT`).
- `layout.ts` shares the rows: every panel gets its minimum (they fit in `MIN_ROWS`, except SESSIONS, which is served last because Alt+R shows the same; a test checks it, so keep it when adding a line to STATS), then a comfortable height, and then they grow from top to bottom. STATS only has the heights of its `DETAILS`; TASKS shows the ones around the current one (`todos.ts`).
- Git is read on `tool_result`, `turn_end`, `agent_end`, `input`, when the editor saves (`SAVED_EVENT`) and every 15 s, one read at a time. The model and the mode are read when drawing, since whoever changes them already redraws.
- Pi does not tell extensions the state of MCP servers or export its `mcp.json` reader. `mcp.ts` reads the names (only names and `enabled`: the file may hold keys) and deduces the state: with registered tools it is connected, with a pending namespace it is connecting. `plugins.ts` asks pi's `DefaultPackageManager`, without installing what is missing.

## Sessions

**Sessions** (`src/extensions/sessions/`) is `/qode:sessions`, Alt+R (`SESSIONS_KEY`) or a click on the session in STATS: a centered panel with this project's sessions, the current one first (`Menu`), those of every working copy. Enter opens one and Tab renames it in the same overlay (`view.ts`); an empty name goes back to its first message.

- They come from pi's `SessionManager.list()`, which reads whole files: only when the panel opens. The current one is added by hand, because pi does not save it until the first answer.
- pi saves them by folder, so a conversation moved to a worktree was not listed from the main folder. `project.ts` asks for the same subfolder of each working copy (`src/shared/worktrees.ts`) and marks those of the others with their branch; opening one moves to its folder. Those of a deleted worktree of qode's (`.qode/worktrees/`, or `<project>-worktrees/`, where they were made before) are found by the name pi gives their folder, so that only this project's are read, and marked as deleted; one already copied out of it (its copy names it as parent) is hidden. Opening one copies it to the main folder (`SessionManager.forkFrom`) and leaves a `qode:moved` message, so the model stops using the old paths. `/resume` is pi's and not changed.
- Pi only switches session from a command, so choosing one runs `/qode:sessions <id>` with `pi.sendUserMessage(…, { expandPromptTemplates: true })`, which leaves the draft alone. Switching stops the agent, so `session_before_switch` asks first if it is working, also for `/new`, `/clear` and `/resume`.
- The current session is renamed with `pi.setSessionName()`; another one, like pi's `/resume` does, by appending to its file with `SessionManager.open()`.

### Several open at once

pi keeps one live session in a process (switching aborts and disposes of the other), so parallel work is several `qode` processes, and each tells the others what it does.

- `src/shared/live.ts`: one file per process in `<pi agent dir>/qode-live/`, written to a temporary one and renamed. Readers delete those of dead processes, and those older than the computer's start, whose pid may be another's by now. `workflow` reads it to warn before committing in a folder where another one is open, and not to delete its worktree.
- `presence.ts` writes this one and reads the rest every 2 s, and emits `LIVE_EVENT` with the project's (`projectOf`: the worktrees share it), which `sidebar` draws (`sessions.ts`).
- **State**: working between `agent_start` and `agent_settled`; waiting while a question that blocks is open, or after a turn that ended in an error. Questions are seen by wrapping `ctx.ui.select/confirm/input/custom` and counting those with `blockedKind` or `blocked`, so a new question must say it blocks, as they all do. pi's `ui_prompt_*` events also count the menus the user opened.
- **Never twice** (two processes would write one conversation): Alt+R, `/qode:sessions <id>`, `/resume` (`session_before_switch`, by file) and a click on the panel (`JUMP_EVENT`) go to the one that has it (`tmux.ts`: `switch-client` to its pane, on the same server) or say where it is. pi's `--session` and `-c` at start are not checked.
- A new one in parallel is `tmux new-window` in the main folder with this same node and script.

## Clear

**Clear** (`src/extensions/clear/`) adds `/clear`, which calls `ctx.newSession()` like pi's `/new`: the chat is emptied, the previous session stays saved and `/resume` returns to it. Like `/new`, it resets the session permissions. It is listed under Suggested in the command menu.

## Farewell

**Farewell** (`src/extensions/farewell/`) is what stays in the terminal after closing qode with Ctrl+C twice, Ctrl+D or `/quit`: null thanking the user, with the session's data on its right (title, time open, activity, model with cost and tokens, folder and branch) and, below, the command to resume it. Without messages it is only null and the thanks. It relies on pi internals, so check it when updating pi:

- It is written on `session_shutdown` with reason `quit`, straight to the terminal, and only if the TUI has already stopped (`stopped`, not in the public type): pi stops it first on a normal exit, but not on SIGTERM, SIGHUP or a lost terminal, when nothing must be written. It is the last extension in `cli.ts`, after `themes` gives the terminal its colors back; that is why values use the terminal's own text color and only null and the thanks use the theme's (`logo`).
- Pi prints its own `pi --session …` afterwards, which opens pi and not qode. `resumeCommand()` (`resume.ts`) copies pi's `getResumeArgs()`, which is not exported, with `qode`, and `silencePiCommand()` replaces `isPersisted()` in that session manager so that pi stays silent. The command is on a line of its own and never cut, so it can be copied.
- In fullscreen mode pi dumps the conversation on exit unless its `fullscreenExitOutput` setting is `resume-hint`. `exit.ts` makes that the default by replacing `SettingsManager.prototype.getFullscreenExitOutput`, without writing `settings.json`: choosing `transcript` in `/settings` still works. In regular mode the conversation is already in the terminal's scrollback and stays.
- `card.ts` draws `PET` untouched; in a narrow terminal the data goes below it. Time is how long qode has been open, while messages, tools, cost and tokens are the whole session's, also what came before resuming it.
