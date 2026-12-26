# Subagents

**Subagents** (`src/extensions/subagents/`) are what the model sends a task to with `qode_subagent`, to read or research without filling its own context. So far there is one, the explorer, which only reads.

- A subagent is a Markdown file in `odd/agents/` (name, description, tools, instructions). `definitions.ts` loads them.
- `child.ts` creates each one with `createAgentSession()` in the same process: no extensions, skills, prompt templates or themes of the user; the project's context files are read as usual. It uses the session's model and reasoning, and its `ModelRuntime` (pi internals: a private field of `ModelRegistry`, check it when updating pi), so that providers registered by extensions and keys given at startup work.
- Its tools are those of its definition that the session has active **and are pi's own**: a `bash` replaced by another extension (remote, sandboxed) would not be replaced in the subagent.
- Its sessions are kept in `<agent directory>/qode-agents/<main session>/`, so `/resume` does not list them. What it spends is added to the main session with `pi.appendUsage()`.
- **Permissions.** `createPermissions()` gives `cli.ts` a `forSubagent` guard, passed to the extension (types in `src/shared/subagents.ts`): the same deny rules, saved rules and session permissions, and, for one that only reads, decided as in plan mode whatever the mode. What needs asking is asked in the user's session, one question at a time and saying who asks (`createRelay()`).
- **Limit:** the user's own extensions are not loaded in a subagent, so a `tool_call` guard of theirs does not apply to it. Acceptable while subagents only read; decide it again before one can write.
- `run.ts` follows one run from its events and never throws: Esc aborts them all. At most 4 run at once, 8 per call.
- The tool is only active with an interface and `read` available: without one nobody could answer their questions.

## Seeing them

- `store.ts` has the session's runs. Each is also kept as `<id>.run.json` beside the subagents' sessions (`records.ts`), written when its status changes, so another day or another terminal can show it; one whose process ended without finishing counts as stopped.
- On each change the store announces them with `SUBAGENTS_EVENT` (`src/shared/subagents.ts`, with the names and texts). `sidebar/` draws the SUBAGENTS panel from it and asks for the screen with `SHOW_SUBAGENTS_EVENT`.
- A subagent is drawn as null in miniature in its kind's color (`agentColor()` in `src/shared/roles.ts`), posed by its current tool, with `src/shared/agentBlock.ts`; the poses are in `src/shared/null/poses.ts`, shared with `chat`. The miniature is the smallest size that keeps both eyes.
- **Birth** (`sidebar/births.ts`): a new run's null travels from the chat's null zone (published by `chat`) to the first row of its block, which is left empty meanwhile. It needs both on screen.
- **Screen** (`view.ts`, `screen.ts`, `transcript.ts`): `/qode:agents`, Alt+W or the panel. Live conversations come from the child session in memory; the rest, from the session files, read again only when they change. `o` switches session from the command handler, the only place pi allows it. It hides while a question is asked (`noQuestions`).
