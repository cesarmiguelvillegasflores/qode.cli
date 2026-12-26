[Documentation](../../README.md) › Learn · [Español](../../es/aprender/extensiones.md)

# Extensions and packages

qode.cli is built on [pi](https://pi.dev), so what is made for pi can be added to it.

| Word | What it is |
|---|---|
| **Extension** | A program (TypeScript) that changes or adds to the agent: a command, a shortcut, a tool, a panel |
| **Package** | What is installed and shared: it can bring extensions, skills, prompts and themes together. It is what other agents call a plugin |
| **Prompt template** | A Markdown file whose name becomes a command |
| **Theme** | The colors |

qode.cli itself is pi plus its own extensions.

## Before installing

An extension runs with full access to your computer, outside the modes and permissions. Install only what you trust, and look at its code or its author first. An extension made for pi may also not fit with qode.cli's screens.

## Install one

Find them in the [gallery of pi packages](https://pi.dev/packages) or on npm, searching for `pi-package`.

- **From the screen:** `/qode:plugins` shows yours and, below, the most downloaded packages of npm and a search. They are **not reviewed**. «Install from npm, git or a folder» takes any other source.
- **From a terminal:**

```bash
qode install npm:@author/package          # from npm
qode install git:github.com/author/repo   # from git
qode install ./my-folder                  # from your computer
```

Add `-l` to install it only in the project. To try one without installing it: `qode -e npm:@author/package`.

Then type `/reload`. It also resets the permissions you had given for the session.

## See, turn off and remove

`/qode:plugins` lists your packages and extensions, with the same names as the STATS panel: those of one folder, such as Omarchy's, are one plugin, which you turn off whole or piece by piece; choose one to turn it off or remove it. From a terminal: `qode list`, `qode remove <source>`, `qode update --extensions` and `qode config`, which turns single pieces of a package on and off.

## Write your own

Put a `.ts` file in `~/.pi/agent/extensions/` (all your projects) or `.pi/extensions/` (one project):

```ts
export default function (pi) {
    pi.registerCommand("hello", {
        description: "Say hello",
        handler: async (_args, ctx) => ctx.ui.notify("Hello!", "info"),
    });
}
```

`/reload` and type `/hello`. You can also ask the agent to write it: pi ships its documentation and examples, and the model can read them.
