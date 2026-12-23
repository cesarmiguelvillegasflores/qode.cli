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

`cli.ts` handles `-v`/`--version` when it is the first argument and passes everything else to pi's `main()`, with qode's extensions in `extensionFactories`; the only change to the arguments is the `--theme` that `argumentosConTemas()` adds (see Themes). So every pi flag, subcommand and slash command works in `qode`. Add behavior as another extension in that list.

Each feature is a folder in `src/extensiones/` (see `docs/adr/0001-organizar-por-extensiones.md`). Only its `index.ts` is imported from outside and registers things in pi; its logic goes in modules that do not use the interface, tested in the matching folder of `pruebas/`. Extensions do not import each other: code that two of them need goes in `src/comun/`, and they talk at runtime through `pi.events` (see Guide).

**Permissions** (`src/extensiones/permisos/`) are an extension that intercepts `tool_call`. Tools in `SIN_CONFIRMACION` run freely. Any other tool, including those of other extensions and MCP servers, shows its path, command or input and asks through `ctx.ui.select`: allow once, allow for this session or block. Escape and aborting also block.

- Without an interface (`ctx.hasUI` false: `-p`, JSON mode or piped input or output) they are always blocked, so those modes are effectively read-only.
- `write` and `edit` share the session permission (`GRUPOS`); any other tool is its own group, so accepting files never authorizes `bash`.
- Session permissions live inside the extension function, which pi runs again on `/new`, `/resume`, `/fork` and `/reload`: all of them reset the permissions.
- `solicitud.ts` decides what the dialog says and whether a call always asks, without the session option.
- `write` and `edit` always ask when the real path is outside `ctx.cwd` or cannot be verified (`rutas.ts`): broken links, errors, or an `edit` of a file that does not exist as written, since pi then tries other spellings. `resolverComoPi()` copies pi's `resolvePath()`, which is not exported: compare them when updating pi.
- Commands matched by `esPeligroso()` (`peligrosos.ts`; a heuristic, not a sandbox) always ask. `bash` can still write outside the project.
- Pass tool input through `escapar()` (`src/comun/texto.ts`) before showing it, so that control sequences in it cannot disguise what is being approved. Never use `console.log` in an extension: it corrupts pi's interface.

**Start screen** (`src/extensiones/inicio/`) replaces pi's header through `ctx.ui.setHeader()`, in the TUI only. Pi runs qode's extensions after the user's, so it also wins over a header set by one of those.

- `tarjeta.ts` draws, centered horizontally and vertically and without a border, the mascot to the left of "qode.cli" in pixel art (`logo.ts`), and below it a summary in two columns: version, folder, git branch and number of active tools on the left (`Datos.info`, built in `index.ts`), and the shortcuts on the right. All its rows have the same width, so they stay aligned when centered; values are cut to fit, the folder from the start. The branch is read once on `session_start` with `leerRama()` (`src/comun/git.ts`, shared with the top bar, like `abreviarCarpeta()` in `src/comun/carpeta.ts`). It centers in the rows between the top bar and pi's editor and footer (`FILAS_OCUPADAS`); when it does not fit, it shows only `qode.cli v…`. No line may be wider than the terminal: pi fails if one is. During the guide's tour it draws the card without the mascot (`Datos.mascota`, set from `qode:tarjeta`): `sin-mascota` keeps the layout with the mascot's gap, and `solo-logo` centers "qode.cli" alone. All three have the same height, whether it fits is always decided with the full card, and its zones do not change with the state.
- The logo is drawn from a `#`/`.` map with half blocks (`pixeles.ts`), one pixel per column and two rows per line, so pixels are square. `src/comun/pet.ts` (shared with the guide) holds the original sprite and `PET`, a hand-fitted half-size version that `pruebas/comun/pet.test.ts` compares with it. Never retouch, crop or scale the mascot by eye. Colors always come from the active theme.
- The header starts with an empty row, which the top bar covers.

**Top bar** (`src/extensiones/barra/`) is one line in the first row: qode, folder, branch, the most recently modified file with uncommitted changes and its added/removed lines, and the model with its thinking level (without a login pi sets a placeholder model whose provider, id and api are `unknown`, not `undefined`). Pi has no fixed area at the top, so it is a non-capturing overlay opened with `ctx.ui.custom()` that never resolves; pi removes it on `/new`, `/resume`, `/fork` and `/reload`. It covers the transcript row beneath it, and while it is visible pi disables dragging the scrollbar and selecting transcript text with the mouse in fullscreen mode.

- `linea.ts` draws it: when it does not fit, it shortens the folder and file path from the start, then drops the file, branch, folder and model, in that order.
- `git.ts` finds the branch and the file. The bar reads them again on `tool_result`, `agent_end` and `input`, one read at a time. Files in `.gitignore` are skipped and new files count all their lines as added.

**Themes** (`src/extensiones/temas/`) are pi JSON themes in `paletas/`, listed in order in `catalogo.ts`. `/theme [name]` lists `system` (pi's theme built from the terminal's colors) first, then qode's, then the rest, with a live preview; the choice is saved as pi's `theme` setting, so `/settings → Theme` works too.

- Pi applies the saved theme before extensions can add themes through `resources_discover`, so `argumentosConTemas()` appends `--theme <paletas>` to the arguments, except for pi's subcommands (`install`, `config`, `auth`, `mcp`…), which may reject unknown options.
- All files share the same `vars` keys and identical `colors` and `export`, which only reference `vars`: a theme is only its palette. `pruebas/temas/paletas.test.ts` checks this, pi's schema and a 4.5:1 contrast of `texto` on the background and panels. Tinted panel backgrounds are the accent mixed into `fondo`, reduced until that contrast holds.
- Pi themes do not paint the main background, so with a qode theme active the terminal gets the theme's `export.pageBg` (OSC 11) and its own back (OSC 111) on another theme or on quit (`fondo.ts`). Pi has no theme-change event: an invisible non-capturing overlay checks the theme when it changes or pi invalidates the screen, which also follows `/settings` and its previews. The background only changes while pi does not follow the terminal (`puedeCambiarFondo()`): with a fixed theme saved, or while `/theme` is open, since its preview stops that. With `system` or a light/dark pair saved, a background change makes the terminal report new colors and pi reapplies the saved theme over the `/settings` preview, so the background stays the terminal's until a qode theme is saved. If qode dies without quitting, the background stays until the terminal is reset.

**Guide** (`src/extensiones/guia/`) is a tour in which the mascot (called null) floats over the screen, frames each element and explains it in a balloon, with pre-written text (steps in `pasos.ts`, text in `textos.ts`). It starts when qode opens in the TUI (`reason === "startup"`), for now every time: `debeMostrarse()` is the only place to change to show it just the first time. `/tour` repeats it.

- It knows where things are through zones (`src/comun/zonas.ts`): the bar and the start screen emit `qode:zonas` on `pi.events` with the rectangle of each segment, the card's mascot (where it is in the full card), "qode.cli" alone and centered (`logo`), the whole summary (`resumen`), each shortcut on its row and the editor, only when they change. Start-screen zones, except the editor, count rows from the start of the transcript; the guide subtracts the rows scrolled off (`filasDesplazadas()`), since pi's startup notices can push the header up, and skips what is no longer visible. Rows above the header and below the editor are measured (`filasAntesDe()`, `filasBajoEditor()`), because they depend on pi's settings. These zones are ignored once the session has messages, since the header has scrolled; the editor stays at the bottom. Steps whose zone is missing are skipped, and the step count only counts the visible ones.
- null on screen is `Escena` (`src/comun/null/`, shared with the help): it opens the mascot, balloon and frame overlays with `tui.showOverlay()` and moves them by changing their options, which pi keeps by reference, asks its caller for the current `Escenario` (text, footer, zone) on every 50 ms frame, and leaves and returns to the card. The timer runs only while it is open; `cerrar()` hides everything and must be called on `session_shutdown`. It takes no keys. `alFrente()` reopens its overlays so they are drawn over one opened later, such as a menu.
- Pi overlays are opaque rectangles, so the frame is thin pieces, each its own non-capturing overlay (`piezas.ts`). In row 0 it is a pocket open at the top; `borde: "dentro"` puts only corners and sides over the editor's own lines, and `"flechas"` only ▶ and ◀ at the sides of a list row, so the rows around it stay visible.
- The tour is a capturing `ctx.ui.custom()` overlay that draws nothing and takes the keys (Enter/→/Space next, ←/Backspace back, Esc skip), and drives an `Escena`.
- The mascot is never altered: it only moves whole (gliding with ease-out, floating one row up and down).
- When the start card is on screen, the mascot leaves it and comes back, through `qode:tarjeta` (`src/comun/zonas.ts`): the tour starts over the card's mascot and sends `sin-mascota`, glides to the first step and then sends `solo-logo`. Enter on the last step or Esc sends `sin-mascota`, hides the balloon and frame, ignores keys and lands the mascot (not floating) on its spot, then sends `completa` and closes. `session_shutdown` closes at once with `completa`. Without the card (too small, or a conversation) none of this happens.
- The first and last steps point at "qode.cli" (`logo`) without a frame (`sinMarco`) and put the mascot and balloon below the summary (`debajoDe: "resumen"`), widening the balloon if they do not fit; `siempre` shows them even without their zone, in the middle of the screen.

**Command menu** (`src/extensiones/comandos/`) opens with Ctrl+P (`ATAJO_COMANDOS` in `src/comun/atajos.ts`) while pi's editor has the focus; in pi's selectors the key keeps its own function. It is a panel centered over the screen (`src/comun/menu.ts`, shared with the shortcuts panel), with commands under a title in groups and pi's shortcut for them on the right. Typing filters, Enter or a click runs the command, and Tab writes it in the editor to add arguments. It relies on pi internals, so check it when updating pi:

- Pi reserves Ctrl+P for `app.model.cycleForward` and discards a `registerShortcut()` that uses it, so the key is read with `ctx.ui.onTerminalInput()`. `liberarTeclas()` (`src/comun/atajos.ts`) also unbinds it from that action, and Ctrl+K from `tui.editor.deleteToLineEnd`, in memory only, so that the shortcuts panel is right; both extensions call it on every key because `/reload` rereads `keybindings.json` after `session_start`.
- `catalogo.ts` asks the editor's autocomplete provider for what it suggests after `/`, because `pi.getCommands()` leaves out pi's own commands. The titles, groups and order of pi's and qode's commands are the `CONOCIDOS` table, with the titles in `textos.ts`: add new ones there. Without an entry, a command goes under Extensions, Prompts, Skills or Other with its own name.
- The panel keeps its height while filtering so it does not jump. Pi overlays are opaque, so what is behind cannot be dimmed.
- `editor.ts` runs a command by calling the editor's `onSubmit()`, the only way to run pi's own commands, and then puts back the draft unless the command left another text.
- `obtenerTui()` (`src/comun/tui.ts`, also used by the panels and the shortcuts) gets pi's TUI from an overlay that closes before it is shown. `componenteConFoco()` uses `getFocusedComponent()`, which is missing from pi's public `TUI` type.

**Shortcuts** (`src/extensiones/atajos/`) lists the keyboard shortcuts in a panel like the command menu, in qode's language, with Ctrl+K, F1 (`TECLAS_ATAJOS`) or `/hotkeys`. Typing searches by action or key, and Enter or a click runs the shortcut.

- `catalogo.ts` holds the shortcuts that work in the chat, by pi action, with the titles in `textos.ts`: add new ones there. Keys are read when it opens, so the user's `keybindings.json` counts; an action without a key is left out, and the scrolling ones only appear in fullscreen mode.
- `ejecutar.ts` runs a shortcut by sending its first key through pi's private `handleTerminalInput()`, as if it were pressed, since pi, the editor and extensions each handle some of them. `/`, `!` and `!!` are typed instead, or put before the draft. Check it when updating pi.
- Pi runs its own commands before those of extensions, so `/hotkeys` cannot be registered: `envio.ts` wraps the editor's `onSubmit()`, on every key because pi replaces it on startup. `atajos` must go before `comandos` in `cli.ts`, to see the key that opens the command menu, which also runs `/hotkeys`.
- Pi gives extensions no way to read the shortcuts registered by other extensions, so the panel does not show them (pi's list did).
- `nombreDeTecla()` (`src/comun/atajos.ts`) writes keys in both menus: arrows as symbols, and keys like Page Up in qode's language.

**Help** (`src/extensiones/ayuda/`) opens a chat with null, with Ctrl+H (`ATAJO_AYUDA`) while pi's editor has the focus, or with `/help`. It is a centered panel (`charla.ts`): null and a balloon on top, and below the topics by group with search, plus "Ask about something else…", which turns the search into a field for a free question. The balloon greets, then summarizes the highlighted topic. Choosing a topic starts its **lesson**: null floats over the screen (`Escena`) and teaches it in person while the user keeps using qode.cli, pointing at things and asking for real actions ("type in the chat", "press Ctrl+L", "press Tab here"). Lessons are pre-written and need no model; a free question goes to the user's model with `pi.sendMessage()` (`triggerTurn`, as `followUp` while the agent works), shown as a compact card (`registerMessageRenderer`; Ctrl+O shows the prompt). `/help <topic>` starts the lesson directly.

- `lecciones.ts` holds each topic's script, with the texts in `textos-lecciones.ts`. A step says what null says (it can use `Info`: model, provider, skills, prompt templates, last tool, pi's keys), what it points at (a zone, or the first one starting with an id ending in `:`) and what ends it (`Espera`). A script can depend on `Info` (without skills, the skills lesson explains how to add one) and ends with the same closing step. Lessons where the agent works (`necesitaModelo`) need a model; without one (or with pi's `unknown` placeholder) the chat says to use `/login` and `/model`.
- `guion.ts` is the state machine: signals (`seguir`, `enviado`, `editor`, `menu`, `evento`) end the step whose `Espera` they meet; `retroceder` goes back (closing the command menu without choosing). A sent text can end several steps at once.
- `clase.ts` runs a lesson. It takes no focus: `onTerminalInput` gives it Enter (next), → (skip), ← (back) and Esc (end) only while the editor is focused and empty, and Esc only while the agent is idle, so Esc still interrupts the agent. On every frame it reads what has the focus and the editor's text: a focused component other than the editor is a menu (signal `menu`, and `alFrente()` so null stays on top, placed beside the menu); Enter with text, followed by an empty editor, is a sent message (signal `enviado`). This also catches pi's own commands (`/session`, `/login`), which fire no `input` event, without wrapping `onSubmit()` again (`atajos` already does, on every key, and two wrappers would nest). The editor is read before the focus, so that Tab in the command menu counts as writing before it counts as closing.
- Pi events move lessons too: `model_select`, `thinking_level_select`, `tool_execution_start` (the last tool, for the text) and `agent_end`. Permission questions come from the permissions extension on `pi.events` (`EVENTO_PERMISO`, `src/comun/permiso.ts`): pi's `ui_prompt_start` is useless in qode, because pi merges overlapping prompts and the top bar is a `ctx.ui.custom()` that never ends. While pi asks, null moves to the top, away from the question.
- null points at the bar's segments, `editor` and `pie` (pi's footer with the context usage, from the start screen), and the command menu: it publishes `menu` and `comando:<name>` for each visible row (`borde: "flechas"`), the highlighted one first, reading the panel's bounds with `onHandle` and `getBounds()` in a microtask after drawing, since pi only knows them after compositing. Other start-screen zones scroll with the transcript and are not used, except the card's mascot, which null leaves at the start and returns to at the end if it is still visible.
- `temas.ts` holds the topics and, for each, `datos`: facts about pi and qode.cli in English for the free questions (`pregunta.ts`), so the model does not invent commands or paths. They and the lesson texts come from pi's `docs/`: check them when updating pi. The prompt says first that this is a teaching request, not a task on the open project (small models otherwise started investigating qode's code and null).
- Ctrl+H is ambiguous in terminals without the kitty keyboard protocol: they send 0x08 for it, which pi also reads as Backspace (and as Ctrl+Backspace in Windows Terminal). `esTeclaAyuda()` (`tecla.ts`) takes a raw 0x08 as Ctrl+H only when the editor or the panel's field is empty and not in Windows Terminal; otherwise it is left as Backspace.
- The start card does not list Ctrl+H: its summary has four rows, which the tour's zones rely on. The tour's last step mentions it instead.

**Panels** (`src/extensiones/paneles/`) show pi's menus and those of other extensions (`/settings`, `/model`, `/theme`, `/resume`, `/mcp`…) in a centered panel like the command menu, instead of in place of the editor. Nothing is needed for a new one: any component shown with `ctx.ui.custom()` without `overlay` gets it. It relies on pi internals, so check it when updating pi:

- Pi puts the editor, and each menu in its place, in one container. `buscarContenedor()` (`src/comun/tui.ts`) finds it by its editor and `contenedor.ts` replaces methods of that instance: the container keeps drawing the editor while the menu is drawn in a non-capturing overlay. The menu stays mounted and keeps the focus pi gave it, so its keys work as always. `session_shutdown` undoes it.
- Questions asked while the agent is working (`ctx.ui.select`, `input`, `editor`), such as permissions, stay at the bottom: the panel would cover the content or diff being approved.
- `contenido.ts` drops the menu's horizontal rules and marks the selected row, which it recognizes by pi's `→` or `›`. If the menu does not fit, it keeps that row in view. The panel does not shrink while a menu is open, so it does not jump when filtering.
- Panels and the command menu have a rounded border (`src/comun/marco.ts`) in the editor's `borderColor`, read on every frame because pi changes it with the thinking level. `borde.ts` makes the editor's border look thinner by dimming that color (SGR 2; `─` is already the thinnest stroke), except for the already soft colors of the `off` and `minimal` levels. Panels have no background: it would stick out of the rounded corners.
- `tituloDe()` gives a title to pi's menus that show none.

**Language** (`src/extensiones/idioma/`) switches qode's own text between English and Spanish with `/language [en|es]`. Pi has no translations, so its menus, notices and command descriptions stay in English.

- The choice is saved as `language` in `qode.json`, in pi's agent directory. Without one, qode uses the system's language (`LC_ALL`, `LC_MESSAGES`, `LANG`), or English if it is not Spanish. A damaged `qode.json` is never overwritten: the change then lasts until qode closes.
- Each extension keeps its text in both languages in its `textos.ts`, with `crearTextos()` (`src/comun/idioma.ts`); a missing translation fails the typecheck. Call `textos()` when drawing or asking, never when loading the module, and never use a visible text as an identifier.
- `idioma` must be the first extension in `cli.ts`, so that the others register their commands in the right language. Pi copies a command's description when it is registered: register commands again on `EVENTO_IDIOMA`. Do not use `ctx.reload()` for this, since it resets the session permissions.
- Only a language chosen with `/language`, not the system's, adds the `reply_language` section to the system prompt.

**External configuration**: pi reads its own agent directory (`~/.pi/agent`, or `PI_CODING_AGENT_DIR`), including credentials, models, settings and the user's other extensions, and saves sessions there unless `--no-session` is given. It also loads context files such as this `CLAUDE.md` when `qode` runs in this repository.

SDK documentation is in `node_modules/@earendil-works/pi-coding-agent/docs/` (`extensions.md` and `cli.md` are the most relevant).

## Conventions

Identifiers and commit messages are in Spanish; user-facing text goes in each extension's `textos.ts`, in English and Spanish. On screen the agent is called "qode.cli" (logo, top bar, texts; the command stays `qode`) and the mascot is called null.

Each feature is developed in its own branch and worktree created from `dev`, so parallel sessions do not step on each other, and is merged into `dev` (then its worktree and branch are deleted) when the user says it is done. Commit each notable change (a finished, verified feature or user-visible change, not every edit) without being asked, and undo or restore through git rather than by hand. All of this follows `.claude/skills/historial-de-cambios/SKILL.md`.
