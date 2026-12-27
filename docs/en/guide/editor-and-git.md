[Documentation](../../README.md) › Guide · [Español](../../es/guia/editor-y-git.md)

# Your editor and lazygit

## Your own editor

![The panel to choose your editor, with the ones installed](../../../assets/screenshots/editor.webp)

qode.cli works with the editor you already use: Neovim, LazyVim, Vim, Helix, VS Code, Zed…

- **`Ctrl+E` in the changes** opens the file at the line you are on and, when you return, the changes are up to date.
- **`Ctrl+G` in the chat** writes your message in it.
- **`/editor`** lists the installed ones. By default it is your system's (`$VISUAL` or `$EDITOR`). There you can also choose to always use yours instead of [the built-in one](changes.md#the-built-in-editor).

## lazygit

![lazygit open from qode.cli, with the files, the branches, the commits and the diff](../../../assets/screenshots/lazygit.webp)

`Alt+G`, `/lazygit` or a click on the branch in STATS opens [lazygit](https://github.com/jesseduffield/lazygit) over the whole terminal: commits, branches, push, conflicts and history. `q` returns to qode.cli.

It is a separate program. If you don't have it, qode.cli shows the command to install it on your system.

---

← [null, your guide](null.md) · [Processes and tasks](processes-and-tasks.md) →
