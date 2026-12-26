# Changes and editor

## Changes

**Changes** (`src/extensiones/cambios/`) is `/qode:changes` or Ctrl+R (`TECLA_CAMBIOS`, read like the other keys, only with the focus on the editor): a full-screen view (`vista.ts`) with the uncommitted files of every git worktree, each under its branch and folder, with search, on the left (`lista.ts`), and the whole chosen file with its changes on the right (`visor.ts`). The keyboard is in one of the two: in the list, letters search and Enter goes to the file; there a cursor moves, Shift or dragging selects, Ctrl+C copies, `[` `]` jump between changes, `e` edits and Esc goes back. Below 80 columns they take turns. Editing happens in the file's place, with the shared editor (`src/comun/editor/`): it then gets every key, and on closing the changes are read again.

- `visor.ts` reads one file at a time and keeps it, so going down the list fast does not start a git for each file. Its rows come from a diff with all the file as context (`leerEntero()`; only the hunks over 20,000 lines), removed ones included, inside a read-only `Documento` of the editor, which gives it the cursor and selection; both draw a line with `pintarLinea()` (`src/comun/editor/pintar.ts`).
- Without a repository, Ctrl+R offers to create one with `git init` (`repositorio.ts`), only if the user chooses it, and never commits; `EVENTO_REPOSITORIO` makes the bar and the panel read git again. It is not offered in the home folder or above, nor when there is a `.git` that git could not read.
- **null explains the changes** (`guia.ts`). The first time the view opens in a run of qode, it forms in a spiral (`src/comun/null/aparicion.ts`: the sprite's own dots, so the last frame is null itself), greets and goes to rest in miniature under the list (its `casa`), where it already is from then on; without room there, null only comes when asked. Ctrl+N (`TECLA_NULL`), in the list and in the file, explains the whole file or, if there is one, the selection, which must hold more than blanks, in balloons, next to the rows each one is about, which the viewer highlights (dimming the rest) instead of framing them, since a frame would cover the lines around. While it talks its keys are its own; a click ends it. It opens after the view (`onHandle`), or the view would cover it, and does not appear during a lesson, where null is already on screen.
- The explanation comes from the user's model through `ctx.modelRegistry.streamSimple()` (`consulta.ts`), apart from the conversation: it is not saved in the session nor interrupts the agent, and Esc aborts it. `explicacion.ts` builds the request (numbered rows, selection, and what was said before the agent's edits, `src/comun/ediciones.ts`) and reads the answer as it arrives, one `[first-last] text` per line. What was already explained is remembered until qode closes (`recuerdo.ts`, in memory, looked up by the request itself), so it is only paid for again if the file, the selection or the language changes; answers to questions are not remembered.

- `src/comun/cambios.ts` reads git, shared with the side panel, which only shows the current worktree (`leerCambios()`); `leerArboles()` reads them all. It compares with `HEAD`, or the empty tree without commits. Keep its flags: they avoid locking the index, which the agent may be using, and running the programs a repository configures (`diff.external`, textconv, fsmonitor). Untracked files have no diff, so they are read directly: only regular files of up to 1 MB.

## Editor

**Editor** (`src/comun/editor/`) edits a file wherever it is drawn: `Editor` draws the text and, apart, the footer, and `archivo.ts` ties it to its file. The changes view uses it in its right column, and the extension `src/extensiones/editor/`, in a centered panel for files without changes. That one opens with `EVENTO_EDITAR` (from `cambios`, when the file has nothing uncommitted). Pi's `Editor` is not used because it turns tabs into spaces and CRLF into LF.

- `documento.ts` holds the text, cursor, selection and undo as lines, each with its own ending, so that saving an untouched file gives the same bytes. `celdas.ts` maps characters to terminal columns and shows control and bidirectional characters as visible symbols.
- `disco.ts` writes inside pi's `withFileMutationQueue()`, in the same file (keeping permissions and links), and only if it still holds what was read; otherwise the view asks to overwrite, reload or keep editing. It refuses binary, non-UTF-8, over 1 MB and very long lines.
- `archivo.ts` checks the file every 1.5 s: without unsaved changes it reloads it; with them it warns. The files saved (`EVENTO_GUARDADO`) are told to the model with the next message (`before_agent_start`, in the extension), without starting a turn.
- `editor.ts` recolors the whole file with pi's `highlightCode()` 150 ms after the last change; the line being typed has no color until then.

## The user's editor

`src/extensiones/editor/propio.ts` opens a file in the user's own editor: Ctrl+E (`TECLA_EDITOR`) in the changes view emits `EVENTO_EDITAR` with `enElSuyo`. `/editor` chooses it, and whether it replaces qode's everywhere; both are saved as `editor` in `qode.json` (`src/comun/editorPropio.ts`).

- `catalogo.ts` holds the known editors, how each one takes the line and whether it has its own window, and finds the installed ones in `PATH`. Without a choice it uses pi's `externalEditor`, `$VISUAL` or `$EDITOR`; an unknown one gets only the file. Omarchy's launcher takes no line, so its chosen editor is run directly.
- Pi's Ctrl+G, which writes the message in an external editor, uses the chosen one too: `mensaje.ts` replaces `SettingsManager.prototype.getExternalEditorCommand`, without writing `settings.json`. Those with a window get `--wait`, since the message is read when the command ends. `escribir.ts` also replaces `handleOpenExternalEditor()` in `InteractiveMode` and `ExtensionEditorComponent`: in fullscreen, pi dumps the conversation in the terminal before opening it, and it stayed above the farewell. Check both when updating pi.
- One in the terminal takes it until it closes (`src/comun/terminal.ts`); if the file changed, `EVENTO_GUARDADO` tells the model. One with a window is opened apart and the file is watched, which only reads git again: who saved it, the user or the agent, cannot be known.

## lazygit

**lazygit** (`src/extensiones/lazygit/`) opens that program with `/lazygit`, Alt+G (`TECLA_LAZYGIT`), a click on the branch in STATS or the button in the changes view; the last two emit `EVENTO_LAZYGIT`. It is not a dependency: without it, `instalar.ts` chooses the command for the system from lazygit's own documentation, and the user can copy it. qode never installs it.

- `src/comun/terminal.ts` stops pi's TUI, gives the terminal to the program and starts the TUI again, as pi does with the external editor. The agent goes on meanwhile, so it asks first if it is working: a permission question waits, unseen, until the user comes back.
- On closing it emits `EVENTO_REPOSITORIO`: the bar, the side panel and the changes view, if it is open, read git again.
