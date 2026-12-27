# Changes and editor

## Changes

**Changes** (`src/extensions/changes/`) is `/qode:changes` or Ctrl+R (`CHANGES_KEY`, read like the other keys, only with the focus on the editor): a full-screen view (`view.ts`) with the uncommitted files of every git worktree, each under its branch and folder, with search, on the left (`list.ts`), and the whole chosen file with its changes on the right (`viewer.ts`). The keyboard is in one of the two: in the list, letters search and Enter goes to the file; there a cursor moves, Shift or dragging selects, Ctrl+C copies, `[` `]` jump between changes, `e` edits and Esc goes back. Below 80 columns they take turns. Editing happens in the file's place, with the shared editor (`src/shared/editor/`): it then gets every key, and on closing the changes are read again.

- `viewer.ts` reads one file at a time and keeps it, so going down the list fast does not start a git for each file. Its rows come from a diff with all the file as context (`readWhole()`; only the hunks over 20,000 lines), removed ones included, inside a read-only `EditorDocument` of the editor, which gives it the cursor and selection; both draw a line with `paintLine()` (`src/shared/editor/paint.ts`).
- **To review and reviewed** (`src/shared/review.ts`, used by this view and by `workflow`): the list shows what the user has not seen, committed or not, and below what they marked (Alt+V one file, Alt+T all). Each worktree has two trees of its files in per-worktree refs, `refs/worktree/qode/`: `reviewed`, the files as the user saw them, and `task`, where the list starts. Marking a file puts into `reviewed` the file as the view showed it, not as it is now. Without them it is what is uncommitted; a large task sets them on starting, keeping the start while something is left to review. Merging a branch carries what was reviewed to where it arrives, and `finish.ts` asks before deleting a worktree with files to review, whose marks go with it. The trees are made with an index apart (`src/shared/snapshot.ts`), keeping the times of the real one so git does not trust stale data; nothing pushes these refs and `git gc` keeps them. The side panel still shows only what is uncommitted.
- Without a repository, Ctrl+R offers to create one (see below).
- **null explains the changes** (`guide.ts`). The first time the view opens in a run of qode, it forms in a spiral (`src/shared/null/appearance.ts`: the sprite's own dots, so the last frame is null itself), greets and goes to rest in miniature under the list (its `home`), where it already is from then on; without room there, null only comes when asked. Ctrl+N (`NULL_KEY`), in the list and in the file, explains the whole file or, if there is one, the selection, which must hold more than blanks, in balloons, next to the rows each one is about, which the viewer highlights (dimming the rest) instead of framing them, since a frame would cover the lines around. While it talks its keys are its own; a click ends it. It opens after the view (`onHandle`), or the view would cover it, and does not appear during a lesson, where null is already on screen.
- The explanation comes from the user's model through `ctx.modelRegistry.streamSimple()` (`query.ts`), apart from the conversation: it is not saved in the session nor interrupts the agent, and Esc aborts it. `explanation.ts` builds the request (numbered rows, selection, and what was said before the agent's edits, `src/shared/edits.ts`) and reads the answer as it arrives, one `[first-last] text` per line. What was already explained is remembered until qode closes (`recall.ts`, in memory, looked up by the request itself), so it is only paid for again if the file, the selection or the language changes; answers to questions are not remembered.

- `src/shared/changes.ts` reads git, shared with the side panel, which only shows the current worktree (`readChanges()`); `readTrees()` reads them all. It compares with `HEAD`, or the empty tree without commits. Keep its flags: they avoid locking the index, which the agent may be using, and running the programs a repository configures (`diff.external`, textconv, fsmonitor). Untracked files have no diff, so they are read directly: only regular files of up to 1 MB.

## New repository

The offer is the same from the changes view and from **repository** (`src/extensions/repository/`), which asks once per folder when qode.cli is opened: `src/shared/offerRepository.ts`, with the git in `src/shared/repository.ts`. `REPOSITORY_EVENT` then makes the bar and the panel read git again.

- It leaves `main` and `dev` with a first commit, which a branch needs to exist and a worktree needs to hold the project. All or nothing: on a failure or a cancel `.git` is removed, so it must only run where `canBeCreated()` accepts: no `.git` here or above, not the home folder or above, not a folder that holds repositories.
- Secrets and dependencies are ignored before `git add`, in a new `.gitignore` or, if there is one, in `.git/info/exclude`.
- A missing name or email is set with `git config --local`, never globally: a user may have one per project. It is read after `init`, so a conditional include by folder counts.
- The startup question waits for the chat, an idle agent and an empty editor, and not before the welcome tour. «Not now» is kept in `qode.json` (`noRepository`); Esc is not.

## Editor

**Editor** (`src/shared/editor/`) edits a file wherever it is drawn: `Editor` draws the text and, apart, the footer, and `file.ts` ties it to its file. The changes view uses it in its right column, and the extension `src/extensions/editor/`, in a centered panel for files without changes. That one opens with `EDIT_EVENT` (from `changes`, when the file has nothing uncommitted). Pi's `Editor` is not used because it turns tabs into spaces and CRLF into LF.

- `document.ts` holds the text, cursor, selection and undo as lines, each with its own ending, so that saving an untouched file gives the same bytes. `cells.ts` maps characters to terminal columns and shows control and bidirectional characters as visible symbols.
- `disk.ts` writes inside pi's `withFileMutationQueue()`, in the same file (keeping permissions and links), and only if it still holds what was read; otherwise the view asks to overwrite, reload or keep editing. It refuses binary, non-UTF-8, over 1 MB and very long lines.
- `file.ts` checks the file every 1.5 s: without unsaved changes it reloads it; with them it warns. The files saved (`SAVED_EVENT`) are told to the model with the next message (`before_agent_start`, in the extension), without starting a turn.
- `editor.ts` recolors the whole file with pi's `highlightCode()` 150 ms after the last change; the line being typed has no color until then.

## The user's editor

`src/extensions/editor/own.ts` opens a file in the user's own editor: Ctrl+E (`EDITOR_KEY`) in the changes view emits `EDIT_EVENT` with `inItsOwn`. `/editor` chooses it, and whether it replaces qode's everywhere; both are saved as `editor` in `qode.json` (`src/shared/ownEditor.ts`).

- `catalog.ts` holds the known editors, how each one takes the line and whether it has its own window, and finds the installed ones in `PATH`. Without a choice it uses pi's `externalEditor`, `$VISUAL` or `$EDITOR`; an unknown one gets only the file. Omarchy's launcher takes no line, so its chosen editor is run directly.
- Pi's Ctrl+G, which writes the message in an external editor, uses the chosen one too: `message.ts` replaces `SettingsManager.prototype.getExternalEditorCommand`, without writing `settings.json`. Those with a window get `--wait`, since the message is read when the command ends. `write.ts` also replaces `handleOpenExternalEditor()` in `InteractiveMode` and `ExtensionEditorComponent`: in fullscreen, pi dumps the conversation in the terminal before opening it, and it stayed above the farewell. Check both when updating pi.
- One in the terminal takes it until it closes (`src/shared/terminal.ts`); if the file changed, `SAVED_EVENT` tells the model. One with a window is opened apart and the file is watched, which only reads git again: who saved it, the user or the agent, cannot be known.

## lazygit

**lazygit** (`src/extensions/lazygit/`) opens that program with `/lazygit`, Alt+G (`LAZYGIT_KEY`), a click on the branch in STATS or the button in the changes view; the last two emit `LAZYGIT_EVENT`. It is not a dependency: without it, `install.ts` chooses the command for the system from lazygit's own documentation, and the user can copy it. qode never installs it.

- `src/shared/terminal.ts` stops pi's TUI, gives the terminal to the program and starts the TUI again, as pi does with the external editor. The agent goes on meanwhile, so it asks first if it is working: a permission question waits, unseen, until the user comes back.
- On closing it emits `REPOSITORY_EVENT`: the bar, the side panel and the changes view, if it is open, read git again.
