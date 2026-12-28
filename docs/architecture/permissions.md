# Permissions, modes and questions

## Permissions

**Permissions** (`src/extensions/permissions/`) are an extension that intercepts `tool_call`. `request.ts` puts each call in a class (`Classroom`) and writes what the dialog says, and `decision.ts` is the table of what each class may do in each mode: allow, ask, always ask (without the session option), review (auto mode) or block. Change the rules there. It asks through `ctx.ui.select`: allow once, allow for this session or block. Escape and aborting also block.

- Without an interface (`ctx.hasUI` false: `-p`, JSON mode or piped input or output) there are no modes: it decides as in manual (`HEADLESS_MODE`) and blocks whatever would ask, except what a saved rule or `--allow` covers (`allowed.ts`).
- `bash_background` (`processes/`) is classified, asked and remembered exactly like `bash`, and denying the `bash` tool denies both. `runsCommands()` (`src/shared/shell.ts`) is the list of tools that run commands: one left out of it would be an "other tool", which one session permission opens to every command.
- The order is: a `deny` rule, the plan-mode block, what always asks, then a saved, session or `--allow` rule. No rule skips plan mode or what always asks.
- `rules.ts` decides what a command permission covers: a prefix (`npm test *`) only for the subcommands in `PROGRAMS`, without options that run another program; otherwise the exact command, which matches only as a whole. `forbids()` is deliberately looser than `meets()`. When adding a program or subcommand, check every option it has.
- `saved.ts` keeps them in `qode-permissions.json` (or in the `qode-permisos.json` of earlier versions while there is no new one) in pi's agent directory, never in the project (a cloned one could bring its own), keyed by its real path. A damaged file authorizes nothing and is not overwritten. `/permissions` (`command.ts`) removes them. "Always" is not offered for `write` and `edit`, nor for rules longer than the dialog can show.
- The web tools (`web.md`) are the `webSearch` and `webFetch` classes, matched by qode's own names only: a tool of another extension called `web_search` stays an "other tool".
- `qode_size_task` only notes a size and is free, like `update_todos`, and so is `qode_subagent`: each call of a subagent is intercepted by itself.
- Subagents get these permissions with `createPermissions().forSubagent` (see `subagents.md`): session permissions are shared, and each kind has limits that no permission lifts (one that only reads is decided as in plan mode, one that checks edits nothing, one that writes edits only its paths).
- qode's task documents (`qode_start_work`, `qode_update_work`, see `workflow.md`) are the `work` class: blocked in plan, allowed otherwise, because starting asks the user itself and updating only writes `odd/tasks/<name>.md`.
- `write` and `edit` share the session permission; each command has its own rule and any other tool is its own group, so accepting files never authorizes `bash`. None of it counts in plan mode.
- Session permissions live inside the extension function, which pi runs again on `/new`, `/resume`, `/fork` and `/reload`: all of them reset the permissions.
- `write` and `edit` always ask when the real path is outside `ctx.cwd` or cannot be verified (`paths.ts`): broken links, errors, or an `edit` of a file that does not exist as written, since pi then tries other spellings. `resolveLikePi()` (`src/shared/paths.ts`) copies pi's `resolvePath()`, which is not exported: compare them when updating pi.
- Commands matched by `isDangerous()` (`dangerous.ts`; a heuristic, not a sandbox) always ask. `bash` can still write outside the project.
- `sensitive.ts` recognizes files that may hold keys, by the written path, the real one or a command that names them. `grep` on a folder is free, so `tool_result` removes the lines of those files and names them. Editing `.git/` or `.pi/` always asks too: hooks and extensions run code without `bash`.
- `readOnly.ts` (in `src/shared/`, because the workflow uses it too) is the closed list of commands allowed in plan mode, the opposite of `dangerous.ts`: whatever its tokenizer or its list does not fully understand (redirections, `$`, wildcards, unknown options that write or run something) is not read-only. When adding a command, check every option it has.
- pi puts a question in the editor's place and focuses it, even under an overlay. Every capturing overlay must therefore set `visible: noQuestions(tui)` (`src/shared/tui.ts`), which hides it while the question lasts: otherwise a key meant for the overlay answers a question the user cannot see.
- Pass tool input through `escapeText()` (`src/shared/text.ts`) before showing it, so that control sequences in it cannot disguise what is being approved. Never use `console.log` in an extension: it corrupts pi's interface.

## Auto mode's reviewer

`review` is auto mode's decision for what is not plainly safe: nobody is asked, a model judges the call. `reviewer.ts` builds what it reads and understands the answer; `check.ts` calls it.

- It reads the user's messages (and their answers to `ask_user`, with the question and the description of the chosen option, which is what they approved), the names and arguments of the agent's calls and, for a subagent, its task and calls. Never tool results: that is where injected instructions come in. The action goes in a section with a random mark so its content cannot close it.
- Two checks, as in Claude Code: a quick one that answers in one line, and, only for what it blocks, a second that reasons and ends with the verdict on its last line (`readReasoned()`). A quick check alone blocked ordinary work, such as a commit plus a script that edits project files; the price is one more call per block and letting through a few more.
- Only `ALLOW` or `BLOCK: reason`, as the whole reply of the first check, is a verdict. Anything else, a failed call, an action over `MAX_ACTION` or any error leaves it without one, and then **the user is asked**: it never runs by default.
- After `BLOCK_LIMIT` blocks in a row, or `TOTAL_LIMIT` in the session, the user is asked too, with the reviewer's reason.
- A saved, session or `--allow` rule skips the review only for what manual mode can cover (`isCoverable()`), and deny rules come before it.
- Model: the `guard` role of the profile, its backup, or else the cheapest recent model of the provider in use (`candidates()` in `src/shared/profiles.ts`). Its usage is added to the session with `appendUsage()`.
- The policy is the prompt in `reviewer.ts`. It is a model's judgement, not a boundary like the plan-mode block or a subagent's limits.

## Modes

**Modes** (`src/extensions/modes/`) are plan, manual and auto. Shift+Tab (`MODE_KEY`, read like the thinking keys) or `/mode [name]` changes the one in `src/shared/mode.ts`, process state that the permissions extension reads on each call. Every `session_start` returns to auto (`INITIAL_MODE`), whatever the last one was in. Another extension asks for plan mode with `PLAN_MODE_EVENT` (the workflow, for a large task, see `workflow.md`); nothing asks to leave it: only the user does, by approving a plan or changing the mode.

- The mode is shown with `setStatus()` (`MODE_STATUS`); `chat/footer.ts` draws it first in the line below the chat, and `chat` publishes its zone, `mode`, for the welcome and the help.
- `plan.ts` is `present_plan`, the tool the model ends a plan with. It is active only in plan mode, and the mode's instructions are its description and `promptGuidelines`, so they enter and leave the prompt with it, even halfway through a turn. Approving changes the mode and the agent goes on in the same turn. Its question is the one of `ask_user` (`src/shared/questionView.ts`) with auto, manual and a row to write in: what is written goes back to the model, which revises the plan and presents it again; Esc returns `terminate: true`, which stops it. Over RPC the row is an option that opens `ui.input`. What the model reads is in English and not translated.
- `typebox`, for the tool's parameters, must be the same version pi uses: change it when updating pi.

## Questions

**Questions** (`src/extensions/questions/`) is `ask_user`, with which the model asks the user to pick one of 2 to 4 options or write an answer; with `multiple`, up to 6 that are marked and sent from a last row (RPC marks them one `select` at a time). The first option is shown as recommended (the tool tells the model to put that one first). In pi's interface it is `src/shared/questionView.ts`, which the plan's approval uses too, shown with `ctx.ui.custom()`, because pi's selector cannot be written in; it carries `QUESTION_VIEW` so that `panels` lays it out like pi's questions. Over RPC it falls back to `ctx.ui.select` and `ctx.ui.input`. Closing it returns `terminate: true`, like closing the plan's question. Without an interface it is taken out of the active tools. It never needs permission.
