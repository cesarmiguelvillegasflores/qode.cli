# Workflow

**Workflow** (`src/extensions/workflow/`) is how qode tells the model to work: size the task, verify it and close with its risk. The texts are not in the code (see `docs/adr/0002-methodology-in-markdown.md`).

- `odd/rules.md` goes in the system prompt of every request, as `systemPromptOptions.sections["workflow"]`. It costs tokens in every request: a test keeps it under 600 words, and what is only needed sometimes goes in a skill.
- `odd/skills/qode-*/SKILL.md` are pi skills, given with `resources_discover`, so pi only lists their description. That event fires at startup and on `/reload`, so turning the workflow off removes the rules at once and the skills from the next one.
- The size of a task is the model's judgement, from the rules: two sizes, a new feature is large, and in doubt it is large. When the rule asked whether someone could finish it from `git diff`, a sign-in with a user administration page was judged "moderate" and done without a document.
- The rules must only name tools that exist. Project context files win over them, which is how a project that works on a single branch says so.
- `odd/es/` is the translation people read, never the model. Changing a file of `odd/` means changing its translation and the digest in its first line: `tests/shared/guides.test.ts` checks it, and that every guide is in `GUIDES` (`src/shared/guides.ts`).
- The user's rules (`qode-rules.md` in pi's agent directory) are read on each request into their own section, after `workflow`, also with the workflow off, and `subagents/child.ts` adds them too. The auto mode reviewer does not read them, so they cannot loosen it; writing that file is outside the project, so the permissions cover it.
- `/qode:workflow` saves `workflow: false` in `qode.json`. It is on by default.
- The rules are guidance, but two steps are enforced (`gate.ts`, a `tool_call` handler): `write`, `edit` and commands that are not read-only (`src/shared/readOnly.ts`), and sending a writer subagent, are refused until the request is sized with `qode_size_task`, and for a large one until its document is started, updated or resumed. Each user message starts a new request. It is not a safety boundary (the permissions are, and the model answers the sizing questions): it only keeps the model from skipping steps. It does not apply without an interface, in plan mode, with the workflow off or without the tool; tools of other extensions and MCP are not covered.
- `qode_size_task` (`size.ts`) asks yes/no questions and derives the size, so there is no medium one to choose.
- `methodology.ts` finds the folders relative to itself (`../../../`), so they must be published next to `src/`.

## Large tasks

A large task has a task document, `odd/tasks/<name>.md`, and, if the user wants, a branch in its own worktree.

- **High risk** (`risk.ts`): the last task of a work is not completed until a verifier has finished since the last edit of the agent or a writer, if `highRisk` was set (kept as a header line of the document) or an edited path looks like permissions, data or delivery. The user can close it without, which goes in the log. It reads the session's entries, so it does not see edits made through `bash` or in another conversation, and does not apply without subagents.
- `document.ts` writes and changes it. The headings follow the language chosen when it was created and both languages are read; a change touches only its lines, so what the user or another tool wrote stays. A task is not completed without evidence: that is enforced here.
- `documents.ts` is the only access to the files. A name is validated and a document reached through a symbolic link is refused, because `qode_update_work` writes it without asking.
- `tools.ts` has `qode_start_work` and `qode_update_work` (names with a prefix: pi keeps the first tool registered with a name). `start_work` asks the user itself, so the permissions allow it in manual and auto; both are blocked in plan. They are registered inactive and activated only with an interface, outside plan mode and with the workflow on.
- **The move.** Pi only switches sessions from a command, so `start_work` returns `terminate`, `agent_settled` sends `/qode:work move` and `sessions.ts` forks the session into the worktree (`SessionManager.forkFrom` + `ctx.switchSession`). The mode goes along (`carryMode()` in `src/shared/mode.ts`): any other session starts in auto. Until then a `tool_call` handler blocks every call, or a tool asked for in the same reply would change the folder being left. That is why `workflow` is registered before `permissions`. In the new folder pi may ask whether to trust the project.
- Saved permissions are kept by folder, so a worktree starts without them.
- `command.ts` (`/qode:work`) lists the documents of every working copy (the copy on its own branch wins), opens them with `EDIT_EVENT` and resumes them, switching to the folder's latest session.
- The message that resumes a work (`WORK_MESSAGE`) and the results of both tools carry `details.name` and `details.tasks`: from them the session knows its current work, and `tasks` draws the panel (`WORK_EVENT`, types in `src/shared/work.ts`).
- `reminder.ts` is what null says when qode.cli opens and a document is unfinished. Not before the welcome tour, over typed text or during a turn.
- `worktree.ts` runs git to read with `fsmonitor` and hooks off. Creating a worktree does run the repository's hooks. Nothing merges or removes a branch or worktree.
