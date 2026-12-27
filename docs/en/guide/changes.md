[Documentation](../../README.md) › Guide · [Español](../../es/guia/cambios.md)

# Review changes

`Ctrl+R` or `/qode:changes` opens, full screen, the files not yet committed in git, whoever changed them, next to the whole chosen file.

![The changes view: the list of files on the left and the chosen file, with what was added and removed, on the right](../../../assets/screenshots/changes.webp)

The files are grouped by worktree (branch and folder). If the folder has no git repository, qode.cli offers to [create one](workflow.md#your-projects-git). A file leaves the list when it is committed.

## In the list

| Key | What it does |
|---|---|
| `↑` `↓` | Choose a file |
| Any letter | Search |
| `Enter` | Go to the file |
| `Tab` | Edit it here |
| `Ctrl+E` | Open it in [your editor](editor-and-git.md) |
| `Ctrl+N` | Ask [null](null.md) to explain it |
| `Alt+G` | Open lazygit |
| `Esc` | Close |

## In the file

| Key | What it does |
|---|---|
| Arrows, `PgUp`, `PgDn` | Move around |
| `[` `]` | Previous or next change |
| `Shift` + arrows, or the mouse | Select |
| `Ctrl+C` | Copy the selection |
| `Ctrl+N` | Ask null to explain the file or the selection |
| `E` | Edit right there |
| `Esc` | Back to the list |

## The built-in editor

Syntax colors, selection with the keyboard or the mouse, copy and paste, and undo. `Ctrl+S` saves and `Esc` closes, asking first if anything is unsaved.

- If the agent or another program changed the file meanwhile, it asks before overwriting it.
- Your next message tells the agent which files you edited.
- It does not open binary files, files that are not UTF-8 or files over 1 MB.

## The CHANGES panel

`Alt+A` gives it the keyboard, to choose a file without leaving the chat. A click works too.

---

← [Workflow](workflow.md) · [null, your guide](null.md) →
