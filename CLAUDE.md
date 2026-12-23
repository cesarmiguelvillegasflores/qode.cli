# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`qode` is a terminal coding agent: a thin CLI over the `@earendil-works/pi-coding-agent` SDK, which provides the agent loop, model access and tools.

## Commands

```bash
npm run typecheck              # tsc (noEmit); the only automated check
node src/cli.ts                # interactive chat
node src/cli.ts "a question"   # one-shot mode
node src/cli.ts --version
```

There is no build step, linter or test suite (`npm test` is the failing npm placeholder). Node runs the `.ts` files directly by stripping types, and the `qode` bin points at `src/cli.ts`. Consequently:

- Relative imports must include the `.ts` extension.
- Only erasable TypeScript syntax works at runtime (no `enum`, parameter properties, etc.); `tsc` is not configured to flag it.
- Type-only imports must use `import type` (`verbatimModuleSyntax`).

## Architecture

`cli.ts` picks one of two modes, both of which get their session from `crearSesion(confirmar)` in `sesion.ts`:

- **Chat** (`chatear` in `chat.ts`): no arguments. Runs the readline loop and slash commands.
- **One-shot** (`preguntar` in `sesion.ts`): the arguments joined as a prompt.

`crearSesion` configures the SDK session (in memory, never persisted) and subscribes to its events. All model output, tool notices and model errors are printed by that subscription, not by the callers of `session.prompt()`.

**Permissions** (`permisos.ts`) are an SDK extension that intercepts `tool_call`. Tools in `SIN_CONFIRMACION` run freely; any other tool has its path and content printed, then calls the injected `Confirmar` callback, which answers `"una-vez"`, `"sesion"` or `"no"` (blocked). `"sesion"` stops the asking, but not the printing, for that tool's group until the process exits: `write` and `edit` share a group (`GRUPOS`), any other tool is its own, so accepting files never authorizes `bash`. Commands matched by `esPeligroso()` (`peligrosos.ts`; a heuristic, not a sandbox) always ask. Each mode supplies its own callback: chat asks y/n/a, one-shot always answers `"no"`, so it is effectively read-only. Print tool input through `escapar()`, so that control sequences in it cannot disguise what is being approved. Enabling a tool means adding it to the `tools` allowlist in `crearSesion`; it then requires confirmation unless also added to `SIN_CONFIRMACION`.

**Readline and cancellation** (`chat.ts`): the permission prompt shares the chat's single readline interface. Ctrl+C aborts the whole request (response, running command or permission prompt) while `session.prompt()` is pending and otherwise closes the terminal. Closing it aborts the `cierre` signal, which ends the pending `question()` and makes a pending permission prompt resolve to a denial.

**Slash commands**: the output functions live in `comandos.ts`, but dispatch is the `if` chain in `chat.ts`. A new command needs both, plus a line in `help()`.

**External configuration**: `DefaultResourceLoader` reads pi's own agent directory (`~/.pi/agent`, or `PI_CODING_AGENT_DIR`), including credentials, models and settings. It also loads context files such as this `CLAUDE.md` when `qode` runs in this repository.

SDK documentation is in `node_modules/@earendil-works/pi-coding-agent/docs/` (`sdk.md` and `extensions.md` are the most relevant).

## Conventions

Identifiers and commit messages are in Spanish; most user-facing CLI text is in English.
