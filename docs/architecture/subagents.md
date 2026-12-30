# Subagents

**Subagents** (`src/extensions/subagents/`) are what the model sends a task to with `qode_subagent`, in a context of their own.

| Kind | Access | Tools | Limits, besides the session's permissions |
| --- | --- | --- | --- |
| explorer | `read` | read, grep, find, ls, bash | decided as in plan mode, whatever the mode |
| verifier | `check` | read, grep, find, ls, bash | edits no file; its commands are asked as the mode says |
| review-risk, -reliability, -resilience, -readability | `read` | read, grep, find, ls, bash | as the explorer |
| writer | `write` | read, grep, find, ls, edit, write | edits only the `paths` of its task; no command that changes anything |

- A subagent is a Markdown file in `odd/agents/` (name, description, tools, `access`, instructions). `definitions.ts` loads them; without `access` it only reads.
- `child.ts` creates each one with `createAgentSession()` in the same process, with no skills, prompt templates or themes of the user; the project's context files are read as usual. It uses its role's model and reasoning (see Profiles) or else the session's, and its `ModelRuntime` (pi internals: a private field of `ModelRegistry`, check it when updating pi), so that providers registered by extensions and keys given at startup work.
- **The user's extensions** are loaded only in a subagent that can change something (`check` and `write`), so that what a `tool_call` guard of theirs forbids applies to it too. It gets `session_shutdown` when it ends. Whatever they would draw or listen to is dropped (`createRelay()`); their questions are asked like any other.
- Its tools are those of its definition that the session has active **and are pi's own**: a `bash` replaced by another extension (remote, sandboxed) would not be replaced in the subagent.
- Its sessions are kept in `<agent directory>/qode-agents/<main session>/`, so `/resume` does not list them. What it spends is added to the main session with `pi.appendUsage()`.
- **Permissions.** `createPermissions()` gives `cli.ts` a `forSubagent` guard, passed to the extension (types in `src/shared/subagents.ts`): the same deny rules, saved rules and session permissions, plus the limits of the table, which no permission lifts. A writer's paths are checked with links followed (`isAllowedPath()`). What needs asking is asked in the user's session, one question at a time and saying who asks.
- `tool.ts` refuses a writer without paths, in plan mode, or two writers in one call whose paths could meet.
- What a writer edits goes in its run (`edited`), and `src/shared/edits.ts` reads it from the tool's result, so the CHANGES panel and Ctrl+R count it as the agent's.
- For the workflow, sending a writer is a change (`workflow/gate.ts`): the request is sized first.
- `run.ts` follows one run from its events and never throws: Esc aborts them all. At most 4 run at once, 8 per call.
- The tool is only active with an interface and `read` available: without one nobody could answer their questions.

**Review.** `/qode:review [what]` (`review.ts`) sends the model the instructions of `odd/skills/qode-review/` as a message, so it also works with the workflow off. The model sends the four reviewers in one call and merges their reports. They are one kind for the color.

## Profiles

`/qode:profiles` (`src/extensions/profiles/`) gives each role (the main agent and each kind of subagent; the four reviewers share one) a model, a thinking level and a backup model. What both extensions need is in `src/shared/profiles.ts`.

- **Which one holds:** the conversation's (a `qode-profile` entry appended to the session, so `/resume` and `/fork` keep it), or else the project's, or else the default. The last two are in the user's `qode.json`, never in the project: a repository must not choose what the user pays for. A project is its git common folder, so its worktrees share it. A whole profile wins, not role by role.
- The main agent's is set with `pi.setModel()`, which does not change pi's default: on editing, and when a new conversation starts, unless qode was started with `--model`, `--provider` or `--thinking`. A resumed one keeps its own.
- **Backup:** `runTask()` does a failed task again with it unless that run had edited something. For the main agent, on `agent_settled` with an error (after pi's own retries) qode switches to it and asks to send the message again: resending on its own could repeat what the failed turn had done.
- **Recommended** (`recommend.ts`): only the provider in use (and, in an aggregator, the same vendor), the latest of each family by the numbers in its name, sorted by output price: the only measure of capability pi gives. Models without price, without reasoning, with a small context or above 100 $/M are left out.
- Pi internals: `levelsOf()` repeats `getSupportedThinkingLevels()` of pi-ai, which pi does not give to extensions.

## Seeing them

- `store.ts` has the session's runs. Each is also kept as `<id>.run.json` beside the subagents' sessions (`records.ts`), written when its status changes, so another day or another terminal can show it; one whose process ended without finishing counts as stopped.
- On each change the store announces them with `SUBAGENTS_EVENT` (`src/shared/subagents.ts`, with the names and texts). `sidebar/` draws the SUBAGENTS panel from it and asks for the screen with `SHOW_SUBAGENTS_EVENT`.
- **Its null** (`src/shared/null/icon.ts`), in its kind's color (`agentRgb()` in `src/shared/roles.ts`: its own, not a theme token, because a theme built from the terminal's palette can give two tokens the same color; a kind whose color is close to the theme's main one takes a spare), posed by its current tool, with `src/shared/agentBlock.ts` for the text beside it. The poses are in `src/shared/null/poses.ts`, shared with `chat`.
  - With kitty's graphics (`getCapabilities().images === "kitty"`) it is the sprite pixel by pixel at an integer scale, an image of two rows, placed with **Unicode placeholders**: ordinary characters whose color is the image's id, so overlays and scrolling treat it as text. Each frame is its own image, so animating only changes the color. Images are sent after the frame is written, and again after a full redraw or a restart of the TUI, which drop them (check it when updating pi). Ghostty is left to the characters until tried. The placeholders and the sending are in `src/shared/kitty.ts`, which the pasted images use too.
  - Elsewhere, the miniature in characters, four rows: the smallest that keeps both eyes.
- **Birth** (`sidebar/births.ts`): a new run's null goes from the chat's null zone (published by `chat`) to its block, which is left empty meanwhile: the icon slides, the miniature travels as the main null does. It needs both on screen.
- **Screen** (`view.ts`, `screen.ts`, `transcript.ts`): `/qode:agents`, Alt+W or the panel. Live conversations come from the child session in memory, which `store.finish()` lets go when the run ends (unless it has no file: one stopped before its first reply); the rest, from the session files, read again only when they change. `a` shows the sessions of the project, those `/resume` shows in the folder, as a tree with their agents. `o` switches session from the command handler, the only place pi allows it. It hides while a question is asked (`noQuestions`).
