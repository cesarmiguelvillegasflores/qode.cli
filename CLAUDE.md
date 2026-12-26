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

`cli.ts` handles `-v`/`--version` when it is the first argument and passes everything else to pi's `main()`, with qode's extensions in `extensionFactories`; the only change to the arguments is the `--theme` that `argumentosConTemas()` adds (see `docs/arquitectura/temas.md`). So every pi flag, subcommand and slash command works in `qode`. Add behavior as another extension in that list. It also sets `PI_SKIP_VERSION_CHECK`, so that pi does not announce its new versions: qode's pi is its own dependency, updated with it in `package.json`.

Each feature is a folder in `src/extensiones/` (see `docs/adr/0001-organizar-por-extensiones.md`). Only its `index.ts` is imported from outside and registers things in pi; its logic goes in modules that do not use the interface, tested in the matching folder of `pruebas/`. When two extensions change the same method of one of pi's components, they use `envolver()` (`src/comun/envolver.ts`), whose layers can be removed in any order. Extensions do not import each other: code that two of them need goes in `src/comun/`, and they talk at runtime through `pi.events` (see `docs/arquitectura/null.md`).

### Where each part is explained

**Before changing a part, read its file**, and only that one: they hold the reasons, limits and pi internals that the code does not show. Update it in the same commit when the behavior changes.

| Working on (in `src/extensiones/` unless noted) | Read |
| --- | --- |
| `permisos/`, `modos/` (plan, manual, auto), `preguntas/` (`ask_user`) | `docs/arquitectura/permisos.md` |
| `chat/` (editor, footer, cover, null in miniature), `actividad/`, `imagenes/` (pasted images) | `docs/arquitectura/chat.md` |
| `tareas/` (`update_todos`), `procesos/` | `docs/arquitectura/tareas.md` |
| `cambios/` (Ctrl+R, null explaining), `editor/`, `lazygit/`, `src/comun/editor/`, `src/comun/cambios.ts` | `docs/arquitectura/cambios.md` |
| `lateral/` (STATS, CHANGES, PROCESSES, TASKS), `sesiones/`, `limpiar/`, `despedida/` | `docs/arquitectura/lateral.md` |
| `inicio/` (start card), `barra/` (top bar, consumption, plan usage) | `docs/arquitectura/inicio.md` |
| `temas/`, `src/comun/papeles.ts` | `docs/arquitectura/temas.md` |
| `bienvenida/`, `ayuda/` (lessons, questions), `src/comun/null/`, zones, `src/comun/transparencia.ts` | `docs/arquitectura/null.md` |
| `paneles/` (pi's menus, long questions), `comandos/`, `atajos/`, `razonamiento/`, `src/comun/marco.ts` | `docs/arquitectura/menus.md` |
| `idioma/`, `busqueda/` | `docs/arquitectura/idioma.md` |
| `flujo/`, `reglas/`, `skills/` (the workflow the model follows) | `docs/arquitectura/flujo.md` |

### Rules for every extension

- **Permissions are the safety boundary.** What each class of call may do in each mode is the table in `permisos/decision.ts`; never add a way around it. Without an interface, whatever would ask is blocked. A new tool that runs shell commands goes in `ejecutaComandos()` (`src/comun/shell.ts`).
- Pass tool input, and any text from outside, through `escapar()` or `escaparLinea()` (`src/comun/texto.ts`) before showing it. Never use `console.log` in an extension: it corrupts pi's interface.
- Pi puts a question in the editor's place and focuses it, even under an overlay. Every capturing overlay must set `visible: sinPreguntas(tui)` (`src/comun/tui.ts`), or a key meant for it answers a question the user cannot see.
- Pi runs each extension function again on `/new`, `/resume`, `/fork` and `/reload`. Undo on `session_shutdown` whatever was wrapped, opened or timed. Keep process state outside the function only on purpose.
- The order in `cli.ts` matters, and its comments say why: `idioma` goes first, `chat` after `paneles`, `lateral` after `chat`, `atajos` before `comandos`, `despedida` last.
- Keys are read with `ctx.ui.onTerminalInput()`, only with the focus on pi's editor (`esEditor(componenteConFoco(tui))`), and are named in `src/comun/atajos.ts`.
- Text: `textos.ts` with `crearTextos()`, both languages, read when drawing and never when loading the module; never use a visible text as an identifier. Register commands again on `EVENTO_IDIOMA`; do not use `ctx.reload()`, which resets the session permissions. What the model reads is in English and not translated.
- Colors come from the active theme on every draw; the start screen, the bar and null use `pintarCon()` (`src/comun/papeles.ts`).
- null is always computed from the original sprite (`SPRITE`): never redraw or distort it, and never show it twice.
- `src/comun/` relies on pi internals (`buscarContenedor()`, `tui.children`, `compositeLineAt`…). When updating pi, check every "pi internals" and "when updating pi" in `docs/arquitectura/`, and keep `typebox` at pi's version.
- When a feature, command or shortcut changes, update what null knows of it (`ayuda/temas.ts`), its page in `docs/en/` and `docs/es/`, and both changelogs.

**External configuration**: pi reads its own agent directory (`~/.pi/agent`, or `PI_CODING_AGENT_DIR`), including credentials, models, settings and the user's other extensions, and saves sessions there unless `--no-session` is given. It also loads context files such as this `CLAUDE.md` when `qode` runs in this repository.

SDK documentation is in `node_modules/@earendil-works/pi-coding-agent/docs/` (`extensions.md` and `cli.md` are the most relevant).

## Conventions

Identifiers and commit messages are in Spanish; user-facing text goes in each extension's `textos.ts`, in English and Spanish. On screen the agent is called "qode.cli" (logo, top bar, texts; the command stays `qode`) and the mascot is called null.

The project is open source (MIT, `LICENSE`) and still in development, installed from a clone for now (no npm package yet). `README.md` (English) and `README.es.md` (Spanish) are its public description, with the same content and, at the top, null, the logo and a button for each language (SVG files in `imagenes/`, in the colors of the two qode themes; null and the logo are copied pixel by pixel from `SPRITE` and `LETRAS`): they hold only the essentials, with screenshots from `imagenes/capturas/` (WebP), and link to the documentation. They present qode.cli as a coding agent that, technically, is a harness. `CONTRIBUTING.md` and `CONTRIBUTING.es.md` follow the same rule.

The user documentation is in `docs/en/` and `docs/es/`, one page per topic with the same structure in both, indexed by `docs/README.md` and `docs/README.es.md`. `docs/arquitectura/` and `docs/adr/` are for whoever changes the code. `pruebas/documentacion/` checks the links, the images and that every page is in both languages.

Versions are in `package.json`, and what changed in each one, in `CHANGELOG.md` and `CHANGELOG.es.md` (same versions, checked by the same test). `.github/workflows/pruebas.yml` runs the tests on Linux, macOS and Windows, and `versiones.yml` creates the GitHub release of each `v*` tag from both changelogs.

`main` is what users install and only holds `src/`, `reglas/`, `skills/`, `imagenes/`, `package.json`, `package-lock.json`, `LICENSE`, `.gitignore`, the two README files, the user documentation (`docs/README*.md`, `docs/en/`, `docs/es/`) and the changelogs, identical to those in `dev`. Everything else (this file, `.github/`, `.claude/`, `docs/arquitectura/`, `docs/adr/`, `pruebas/`, `tsconfig.json`, the contributing guides) is for developing qode and exists only in `dev`, so the pages in `main` link to it with absolute URLs to `dev` (a test checks it), and `src/` must not need it at runtime. Publish with the skill's "Publicar en main" and never merge `main` into `dev`: it would delete those files.

All work is done and committed directly on `dev`, in `~/Projects/qode_cli-dev`, without feature branches or worktrees. Commit each notable change (a finished, verified feature or user-visible change, not every edit) without being asked, and undo or restore through git rather than by hand. All of this follows `.claude/skills/historial-de-cambios/SKILL.md`.
