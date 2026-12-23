# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`qode` is a terminal coding agent: it opens the interface of pi (`@earendil-works/pi-coding-agent`) with its own permissions extension. Pi provides the interface, agent loop, model access, tools and sessions.

## Commands

```bash
npm run typecheck              # tsc (noEmit), including the tests
npm test                       # node:test, everything in pruebas/
node --test pruebas/permisos/rutas.test.ts   # a single test file
node src/cli.ts                # pi's interface
node src/cli.ts "a question"   # the same, with the message already sent
node src/cli.ts -p "a question" # print the answer and exit
node src/cli.ts -v             # qode's version, from package.json
```

There is no build step or linter. Node runs the `.ts` files directly by stripping types, and the `qode` bin points at `src/cli.ts`. Consequently:

- Relative imports must include the `.ts` extension.
- Only erasable TypeScript syntax works at runtime (no `enum`, parameter properties, etc.); `tsc` is not configured to flag it.
- Type-only imports must use `import type` (`verbatimModuleSyntax`).

## Architecture

`cli.ts` handles `-v`/`--version` when it is the first argument and passes everything else unchanged to pi's `main()`, with `permisos` in `extensionFactories`. So every pi flag, subcommand and slash command works in `qode`. Add behavior as another extension in that list.

Each feature is a folder in `src/extensiones/` (see `docs/adr/0001-organizar-por-extensiones.md`). Only its `index.ts` is imported from outside and registers things in pi; its logic goes in modules that do not use the interface, tested in the matching folder of `pruebas/`. Extensions do not import each other: code that two of them need goes in `src/comun/` (not created yet).

**Permissions** (`src/extensiones/permisos/`) are an extension that intercepts `tool_call`. Tools in `SIN_CONFIRMACION` run freely. Any other tool, including those of other extensions and MCP servers, shows its path, command or input and asks through `ctx.ui.select`: allow once, allow for this session or block. Escape and aborting also block.

- Without an interface (`ctx.hasUI` false: `-p`, JSON mode or piped input or output) they are always blocked, so those modes are effectively read-only.
- `write` and `edit` share the session permission (`GRUPOS`); any other tool is its own group, so accepting files never authorizes `bash`.
- Session permissions live inside the extension function, which pi runs again on `/new`, `/resume`, `/fork` and `/reload`: all of them reset the permissions.
- `solicitud.ts` decides what the dialog says and whether a call always asks, without the session option.
- `write` and `edit` always ask when the real path is outside `ctx.cwd` or cannot be verified (`rutas.ts`): broken links, errors, or an `edit` of a file that does not exist as written, since pi then tries other spellings. `resolverComoPi()` copies pi's `resolvePath()`, which is not exported: compare them when updating pi.
- Commands matched by `esPeligroso()` (`peligrosos.ts`; a heuristic, not a sandbox) always ask. `bash` can still write outside the project.
- Pass tool input through `escapar()` before showing it, so that control sequences in it cannot disguise what is being approved. Never use `console.log` in an extension: it corrupts pi's interface.

**External configuration**: pi reads its own agent directory (`~/.pi/agent`, or `PI_CODING_AGENT_DIR`), including credentials, models, settings and the user's other extensions, and saves sessions there unless `--no-session` is given. It also loads context files such as this `CLAUDE.md` when `qode` runs in this repository.

SDK documentation is in `node_modules/@earendil-works/pi-coding-agent/docs/` (`extensions.md` and `cli.md` are the most relevant).

## Conventions

Identifiers and commit messages are in Spanish; most user-facing CLI text is in English.
