# Language and search tools

## Language

**Language** (`src/extensiones/idioma/`) switches qode's own text between English and Spanish with `/language [en|es]`. Pi has no translations, so its menus, notices and command descriptions stay in English.

- The choice is saved as `language` in `qode.json`, in pi's agent directory. Without one, qode uses the system's language (`LC_ALL`, `LC_MESSAGES`, `LANG`), or English if it is not Spanish. A damaged `qode.json` is never overwritten (`src/comun/ajustes.ts`): the change then lasts until qode closes.
- Each extension keeps its text in both languages in its `textos.ts`, with `crearTextos()` (`src/comun/idioma.ts`); a missing translation fails the typecheck. Call `textos()` when drawing or asking, never when loading the module, and never use a visible text as an identifier.
- `idioma` must be the first extension in `cli.ts`, so that the others register their commands in the right language. Pi copies a command's description when it is registered: register commands again on `EVENTO_IDIOMA`. Do not use `ctx.reload()` for this, since it resets the session permissions.
- Only a language chosen with `/language`, not the system's, adds the `reply_language` section to the system prompt.

## Search tools

**Search tools** (`src/extensiones/busqueda/`) turns on pi's `grep`, `find` and `ls`, which pi ships inactive, so that the model explores without a permission question for each `bash` search. It does it with `pi.setActiveTools()` on `session_start`, except on `/reload`, where pi keeps the session's tools.

- The user's choice wins (`porActivar()` in `herramientas.ts`): a `defaultTools` setting with plain names is the whole list, and `-grep` there removes it; without `read` active (`--no-tools`, `--no-builtin-tools`) nothing is added; and pi ignores the ones that `--tools` with plain names or `--exclude-tools` leave out. `--tools -grep` has no effect, since an extension cannot see it: use `--exclude-tools grep`.
- With the three and `bash` active, it adds a rule to the system prompt to prefer them, because pi describes `bash` as the tool for "ls, grep, find, etc.".
