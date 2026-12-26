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
