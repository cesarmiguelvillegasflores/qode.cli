# Panels, command menu, shortcuts and thinking level

## Panels

**Panels** (`src/extensions/panels/`, drawn by `src/shared/panel/`) show pi's menus and those of other extensions (`/settings`, `/model`, `/theme`, `/resume`, `/mcp`…) in a centered panel like the command menu, instead of in place of the editor. Nothing is needed for a new one: any component shown with `ctx.ui.custom()` without `overlay` gets it. It relies on pi internals, so check it when updating pi:

- Pi puts the editor, and each menu in its place, in one container. `findContainer()` (`src/shared/tui.ts`) finds it by its editor and `container.ts` wraps methods of that instance: the container keeps drawing the editor while the menu is drawn in a non-capturing overlay. The menu stays mounted and keeps the focus pi gave it, so its keys work as always. `session_shutdown` undoes it.
- Questions asked while the agent is working (`ctx.ui.select`, `input`, `editor`), such as permissions, and those qode asks on its own with the agent stopped (the workflow's, told with `ASK_EVENT` just before), stay at the bottom: the panel would cover what the user looks at to answer. Pi draws them whole and cuts them from below, options included, so `clamp()` (`question.ts`) fits them in the screen: the options stay and the text scrolls (page keys, Shift+↑↓, wheel), with a notice that there is more, since a command must be readable in full before approving it.
- `content.ts` drops the menu's horizontal rules and marks the selected row, which it recognizes by pi's `→` or `›`. If the menu does not fit, it keeps that row in view. The panel does not shrink while a menu is open, so it does not jump when filtering.
- Panels, the command menu and null's balloons have a thin border hugging their content (`src/shared/frame.ts`: `▁ ▕ ▏ ▔`, the side of each cell facing inside, with empty corners) in the editor's `borderColor`, read on every frame because it changes with bash mode (null's balloons use the theme's `borderAccent`). A box-drawing line (`│ ─ ╭`) runs through the middle of its cell, and a cell cannot be half the color outside and half the panel's: over a colored transcript it left a dark ring. `frameLines()` marks its lines for transparency, and whoever opens a panel calls `makeTransparent(tui)`: the corners show what is beneath, the lines take its background and the inside stays opaque. Panels have no background of their own.
- `titleOf()` gives a title to pi's menus that show none.

## Command menu

**Command menu** (`src/extensions/commands/`) opens with Ctrl+P (`COMMANDS_SHORTCUT` in `src/shared/shortcuts.ts`) while pi's editor has the focus; in pi's selectors the key keeps its own function. It is a panel centered over the screen (`src/shared/menu.ts`, shared with the shortcuts panel), with commands under a title in groups and pi's shortcut for them on the right. Typing filters, Enter or a click runs the command, and Tab writes it in the editor to add arguments. It relies on pi internals, so check it when updating pi:

- Pi reserves Ctrl+P for `app.model.cycleForward` and discards a `registerShortcut()` that uses it, so the key is read with `ctx.ui.onTerminalInput()`. `releaseKeys()` (`src/shared/shortcuts.ts`) also unbinds it from that action, and Ctrl+K from `tui.editor.deleteToLineEnd`, and replaces Shift+Tab with Shift+↑/↓ in `app.thinking.cycle` (see Thinking level), in memory only, so that the shortcuts panel is right; both extensions call it on every key because `/reload` rereads `keybindings.json` after `session_start`.
- `catalog.ts` asks the editor's autocomplete provider for what it suggests after `/`, because `pi.getCommands()` leaves out pi's own commands. The titles, groups and order of pi's and qode's commands are the `KNOWN` table, with the titles in `texts.ts`: add new ones there. Without an entry, a command goes under Extensions, Prompts, Skills or Other with its own name.
- The panel keeps its height while filtering so it does not jump. Pi overlays are opaque, so what is behind cannot be dimmed.
- `src/shared/run.ts` runs a command by calling the editor's `onSubmit()`, the only way to run pi's own commands, and then puts back the draft unless the command left another text.
- `getTui()` (`src/shared/tui.ts`, also used by the panels and the shortcuts) gets pi's TUI from an overlay that closes before it is shown. `focusedComponent()` uses `getFocusedComponent()`, which is missing from pi's public `TUI` type.

## Shortcuts

**Shortcuts** (`src/extensions/shortcuts/`) lists the keyboard shortcuts in a panel like the command menu, in qode's language, with Ctrl+K, F1 (`SHORTCUTS_KEYS`) or `/hotkeys`. Typing searches by action or key, and Enter or a click runs the shortcut.

- `catalog.ts` holds the shortcuts that work in the chat, by pi action, with the titles in `texts.ts`: add new ones there. Keys are read when it opens, so the user's `keybindings.json` counts; an action without a key is left out, and the scrolling ones only appear in fullscreen mode.
- `run.ts` runs a shortcut by sending its first key through pi's private `handleTerminalInput()`, as if it were pressed, since pi, the editor and extensions each handle some of them. `/`, `!` and `!!` are typed instead, or put before the draft. Check it when updating pi.
- Pi runs its own commands before those of extensions, so `/hotkeys` cannot be registered: `send.ts` wraps the editor's `onSubmit()`, on every key because pi replaces it on startup. `shortcuts` must go before `commands` in `cli.ts`, to see the key that opens the command menu, which also runs `/hotkeys`.
- Pi gives extensions no way to read the shortcuts registered by other extensions, so the panel does not show them (pi's list did).
- `keyName()` (`src/shared/shortcuts.ts`) writes keys in both menus: arrows as symbols, and keys like Page Up in qode's language.

## Thinking level

**Thinking level** (`src/extensions/reasoning/`) raises it with Shift+↑ and lowers it with Shift+↓ (`THINKING_KEYS` in `src/shared/shortcuts.ts`) while pi's editor has the focus, stopping at both ends. They replace pi's Shift+Tab, which only goes forward.

- Pi does not tell extensions which levels the model supports. `moveLevel()` (`levels.ts`) relies on `setThinkingLevel()` replacing an unsupported level with the nearest supported one, upwards first, and tries them in order until the level changes.
- `releaseKeys()` puts the two keys in pi's `app.thinking.cycle` so that pi's own hints (`/thinking`, `/settings`) name them, but the extension reads them first with `onTerminalInput()`. If the user gave that action another key, it keeps working as in pi.

## Screens over a question

With a question waiting, the keys of the changes, addons, agents, processes and documentation screens, and lazygit's, still open them: the question stays mounted underneath and gets the focus back when the screen closes (pi restores it). `canOpenScreen()` accepts a question as well as the editor, and `overQuestion()` notes which one, so `noQuestions()` does not hide the screen or its overlays for it. A dialog of the screen's own stacks on the question in pi and hides the screen as any question does. Sessions are left out: switching would lose the question. Do not hide the question's panel with `visible` meanwhile: it did not come back.
