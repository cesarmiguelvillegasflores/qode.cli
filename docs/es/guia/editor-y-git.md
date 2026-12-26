[Documentación](../../README.es.md) › Guía · [English](../../en/guide/editor-and-git.md)

# Tu editor y lazygit

## Tu propio editor

![El panel para elegir tu editor, con los que están instalados](../../../assets/screenshots/editor.webp)

qode.cli funciona con el editor que ya usas: Neovim, LazyVim, Vim, Helix, VS Code, Zed…

- **`Ctrl+E` en los cambios** abre el archivo en la línea donde estás y, al volver, los cambios están al día.
- **`Ctrl+G` en el chat** te deja escribir en él tu mensaje.
- **`/editor`** muestra los que tienes instalados. Por defecto es el de tu sistema (`$VISUAL` o `$EDITOR`). Ahí también puedes elegir usar siempre el tuyo en vez del [integrado](cambios.md#el-editor-integrado).

## lazygit

![lazygit abierto desde qode.cli, con los archivos, las ramas, los commits y las diferencias](../../../assets/screenshots/lazygit.webp)

`Alt+G`, `/lazygit` o un clic en la rama del panel ESTADO abre [lazygit](https://github.com/jesseduffield/lazygit) en toda la terminal: commits, ramas, push, conflictos e historial. Con `q` vuelves a qode.cli.

Es un programa aparte. Si no lo tienes, qode.cli te muestra el comando para instalarlo en tu sistema.

---

← [null, tu guía](null.md) · [Procesos y tareas](procesos-y-tareas.md) →
