# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`qode` is a terminal coding agent: it opens the interface of pi (`@earendil-works/pi-coding-agent`) with its own permissions extension. Pi provides the interface, agent loop, model access, tools and sessions.

## Commands

```bash
npm run typecheck              # tsc (noEmit), including the tests
npm test                       # node:test, everything in tests/
node --test tests/permissions/paths.test.ts   # a single test file
node src/cli.ts                # pi's interface
node src/cli.ts "a question"   # the same, with the message already sent
node src/cli.ts -p "a question" # print the answer and exit
node src/cli.ts -v             # qode's version, from package.json
```

There is no linter, and no build step to develop: Node runs the `.ts` files directly by stripping types. The `qode` bin is `src/qode.js`, which runs `src/cli.ts` from a clone and `dist/cli.js` from the npm package, because Node does not strip types inside `node_modules`; `npm pack` and `npm publish` build `dist/` first (`scripts/build.mjs`, `tsconfig.build.json`), with the same folders as `src/`, so paths relative to a module keep working. What the package holds is `files` in `package.json`, and pi's versions are pinned. CI installs the package and runs it. Consequently:

- Relative imports must include the `.ts` extension.
- Only erasable TypeScript syntax works at runtime (no `enum`, parameter properties, etc.); `tsc` is not configured to flag it.
- Type-only imports must use `import type` (`verbatimModuleSyntax`).

## Architecture

`cli.ts` handles `-v`/`--version` when it is the first argument and passes everything else to pi's `main()`, with qode's extensions in `extensionFactories`; the only change to the arguments is the `--theme` that `argumentsWithThemes()` adds (see `docs/architecture/themes.md`). So every pi flag, subcommand and slash command works in `qode`. Add behavior as another extension in that list. It also sets `PI_SKIP_VERSION_CHECK`, so that pi does not announce its new versions: qode's pi is its own dependency, updated with it in `package.json`.

Each feature is a folder in `src/extensions/` (see `docs/adr/0001-organize-by-extensions.md`). Only its `index.ts` is imported from outside and registers things in pi; its logic goes in modules that do not use the interface, tested in the matching folder of `tests/`. When two extensions change the same method of one of pi's components, they use `wrapMethod()` (`src/shared/wrap.ts`), whose layers can be removed in any order. Extensions do not import each other: code that two of them need goes in `src/shared/`, and they talk at runtime through `pi.events` (see `docs/architecture/null.md`).

### Where each part is explained

**Before changing a part, read its file**, and only that one: they hold the reasons, limits and pi internals that the code does not show. Update it in the same commit when the behavior changes.

| Working on (in `src/extensions/` unless noted) | Read |
| --- | --- |
| `permissions/`, `modes/` (plan, manual, auto), `questions/` (`ask_user`) | `docs/architecture/permissions.md` |
| `chat/` (editor, footer, cover, null in miniature), `activity/`, `images/` (pasted images), `history/` (↑ across sessions), `sounds/`, `voice/` | `docs/architecture/chat.md` |
| `tasks/` (`update_todos`), `processes/` | `docs/architecture/tasks.md` |
| `web/` (`qode_web_search`, `qode_web_fetch`), `browser/` (the browser of Playwright's MCP server) | `docs/architecture/web.md` |
| `changes/` (Ctrl+R, null explaining), `repository/` (creating git), `editor/`, `lazygit/`, `src/shared/editor/`, `src/shared/changes.ts` | `docs/architecture/changes.md` |
| `sidebar/` (STATS, CHANGES, PROCESSES, TASKS), `sessions/`, `clear/`, `farewell/` | `docs/architecture/sidebar.md` |
| `startup/` (start card), `topbar/` (top bar, consumption, plan usage) | `docs/architecture/startup.md` |
| `themes/`, `src/shared/roles.ts` | `docs/architecture/themes.md` |
| `welcome/`, `help/` (lessons, questions), `src/shared/null/`, zones, `src/shared/transparency.ts` | `docs/architecture/null.md` |
| `panels/` (pi's menus, long questions), `commands/`, `shortcuts/`, `reasoning/`, `src/shared/frame.ts` | `docs/architecture/menus.md` |
| `language/`, `search/` | `docs/architecture/language.md` |
| `handbook/` (the documentation screen), `addons/` (skills, MCP servers and extensions), `src/shared/browser.ts` | `docs/architecture/screens.md` |
| `workflow/`, `odd/` (the workflow the model follows) | `docs/architecture/workflow.md` |
| `subagents/`, `odd/agents/` (`qode_subagent`, the kinds of subagent and `/qode:review`, their screen, panel and nulls), `profiles/` (`/qode:profiles`), `src/shared/profiles.ts` | `docs/architecture/subagents.md` |

### Rules for every extension

- **Permissions are the safety boundary.** What each class of call may do in each mode is the table in `permissions/decision.ts`; never add a way around it. In auto mode, `review` means a model judges the call (`permissions/reviewer.ts`); without its verdict the user is asked, never allowed. A subagent gets the same ones, with `permissions.forSubagent`. Without an interface, whatever would ask is blocked. A new tool that runs shell commands goes in `runsCommands()` (`src/shared/shell.ts`).
- Pass tool input, and any text from outside, through `escapeText()` or `escapeLine()` (`src/shared/text.ts`) before showing it. Never use `console.log` in an extension: it corrupts pi's interface.
- Pi puts a question in the editor's place and focuses it, even under an overlay. Every capturing overlay must set `visible: noQuestions(tui)` (`src/shared/tui.ts`), or a key meant for it answers a question the user cannot see. The screens the user can open over a question (changes, addons, agents, processes, documentation) check their key with `canOpenScreen()` and open with `overQuestion()`, which lets them, and what they open, stay visible over it.
- Pi runs each extension function again on `/new`, `/resume`, `/fork` and `/reload`. Undo on `session_shutdown` whatever was wrapped, opened or timed. Keep process state outside the function only on purpose.
- The order in `cli.ts` matters, and its comments say why: `language` goes first, `workflow` before `permissions`, `chat` after `panels`, `sidebar` after `chat`, `shortcuts` before `commands`, `farewell` last.
- Keys are read with `ctx.ui.onTerminalInput()`, only with the focus on pi's editor (`isEditor(focusedComponent(tui))`), and are named in `src/shared/shortcuts.ts`.
- Text: `texts.ts` with `createTexts()`, both languages, read when drawing and never when loading the module; never use a visible text as an identifier. Register commands again on `LANGUAGE_EVENT`; do not use `ctx.reload()`, which resets the session permissions. What the model reads is in English and not translated; the guides in `odd/` also have a copy in `odd/es/` for the user to read, to update with them (a test checks it).
- Colors come from the active theme on every draw; the start screen, the bar and null use `paintWith()` (`src/shared/roles.ts`). The one exception is the color of each kind of subagent, which is its own so it is never taken for the main null (`agentRgb()`, same file).
- null is always computed from the original sprite (`SPRITE`): never redraw or distort it, and never show the main one twice (those of the subagents are other nulls, each in its color; on kitty they are images of the same pixels, `src/shared/null/icon.ts`).
- `src/shared/` relies on pi internals (`findContainer()`, `tui.children`, `compositeLineAt`…). When updating pi, check every "pi internals" and "when updating pi" in `docs/architecture/`, and keep `typebox` at pi's version.
- When a feature, command or shortcut changes, update what null knows of it (`help/topics.ts`), its page in `docs/en/` and `docs/es/`, and both changelogs.

**External configuration**: pi reads its own agent directory (`~/.pi/agent`, or `PI_CODING_AGENT_DIR`), including credentials, models, settings and the user's other extensions, and saves sessions there unless `--no-session` is given. It also loads context files such as this `CLAUDE.md` when `qode` runs in this repository.

SDK documentation is in `node_modules/@earendil-works/pi-coding-agent/docs/` (`extensions.md` and `cli.md` are the most relevant).

## Conventions

qode is developed in English: folders, files, identifiers, comments, tests, technical notes and commit messages. User-facing text goes in each extension's `texts.ts`, in English and Spanish. On screen the agent is called "qode.cli" (logo, top bar, texts; the command stays `qode`) and the mascot is called null.

The project is open source (MIT, `LICENSE`) and still in development, installed with npm (`qode.cli`) or from a clone. The npm package is published by the maintainer from `dev`, at the version's tag. `README.md` (English) and `README.es.md` (Spanish) are its public description, with the same content and, at the top, null, the logo and a button for each language (SVG files in `assets/`, in the colors of the two qode themes; null and the logo are copied pixel by pixel from `SPRITE` and `LETTERS`): they hold only the essentials, with screenshots from `assets/screenshots/` (WebP), and link to the documentation. They present qode.cli as a coding agent that, technically, is a harness. `CONTRIBUTING.md` and `CONTRIBUTING.es.md` follow the same rule.

The user documentation is in `docs/en/` and `docs/es/`, one page per topic with the same structure in both, indexed by `docs/README.md` and `docs/README.es.md`. `docs/architecture/` and `docs/adr/` are for whoever changes the code. `tests/documentation/` checks the links, the images and that every page is in both languages.

Versions are in `package.json`, and what changed in each one, in `CHANGELOG.md` and `CHANGELOG.es.md` (same versions, checked by the same test). `.github/workflows/tests.yml` runs the tests on Linux, macOS and Windows, and `releases.yml` creates the GitHub release of each `v*` tag from both changelogs.

`main` is what users install and only holds `src/`, `odd/`, `assets/`, `package.json`, `package-lock.json`, `LICENSE`, `.gitignore`, the two README files, the user documentation (`docs/README*.md`, `docs/en/`, `docs/es/`) and the changelogs, identical to those in `dev`. Everything else (this file, `.github/`, `.claude/`, `docs/architecture/`, `docs/adr/`, `tests/`, `tsconfig.json`, the contributing guides) is for developing qode and exists only in `dev`, so the pages in `main` link to it with absolute URLs to `dev` (a test checks it), and `src/` must not need it at runtime. Publish with the skill's "Publish to main" and never merge `main` into `dev`: it would delete those files.

All work is done and committed directly on `dev`, in `~/Projects/qode_cli-dev`, without feature branches or worktrees. Commit each notable change (a finished, verified feature or user-visible change, not every edit) without being asked, and undo or restore through git rather than by hand. All of this follows `.claude/skills/change-history/SKILL.md`.
