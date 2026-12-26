<div align="center">

<h1><picture><source media="(prefers-color-scheme: dark)" srcset="imagenes/logo-oscuro.svg"><img alt="qode.cli" src="imagenes/logo-claro.svg" width="420"></picture></h1>

<p><strong>The coding agent that explains the code it writes</strong></p>

<a href="README.md"><picture><source media="(prefers-color-scheme: dark)" srcset="imagenes/idioma-en-activo-oscuro.svg"><img alt="English" src="imagenes/idioma-en-activo-claro.svg"></picture></a>
<a href="README.es.md"><picture><source media="(prefers-color-scheme: dark)" srcset="imagenes/idioma-es-oscuro.svg"><img alt="Español" src="imagenes/idioma-es-claro.svg"></picture></a>

</div>

**AI writes code faster than you can understand it. With qode.cli, you don't fall behind.**

Ask for what you need and qode.cli builds it in your project, from the terminal. Then null, its guide, walks you through the changes and explains what the AI did in each part. Some lines you don't understand? Select them and ask. You move at the speed of AI, and the code is still yours.

<img src="imagenes/capturas/sesion.webp" alt="A qode.cli session: the conversation, and beside it the status, the changes and the tasks">

<div align="center">

[Installation](#installation) · [Features](#features) · [Documentation](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/README.md) · [Releases](https://github.com/cesarmiguelvillegasflores/qode.cli/releases) · [Contributing](#contributing)

</div>

> [!WARNING]
> **qode.cli is in active development.** It works and is used daily, but commands, shortcuts, texts and configuration may change between versions. There is no npm package yet: for now you install it from this repository.

## Why qode.cli?

- **You understand what the AI writes**: null, its guide, explains the changes line by line, inside the terminal.
- **You are in control**: it shows exactly what it is going to do before doing it, and you decide how much freedom to give it.
- **You don't leave the terminal**: changes, editor, git, processes and tasks, in one place.
- **You choose the model**: Claude, ChatGPT, Gemini, OpenRouter or a local one.
- **In English and Spanish**.

For whoever uses it, it is a coding agent. Inside, it is a *harness*: the program that gives an AI model its tools, permissions and interface. It is built on [pi](https://github.com/earendil-works/pi), and pi's options and commands also work. [How it works](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/en/project/how-it-works.md).

## Installation

You need [Node.js](https://nodejs.org/) 22.19 or newer, [git](https://git-scm.com/), and an account with a model provider or a local model. On Windows, also [Git for Windows](https://git-scm.com/download/win).

```bash
git clone https://github.com/cesarmiguelvillegasflores/qode.cli.git
cd qode.cli
npm install --omit=dev
npm link
```

To update it, run `git pull` and `npm install --omit=dev` in that folder. [More about the installation](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/en/getting-started/installation.md).

## Getting started

```bash
cd ~/my-project
qode
```

<img src="imagenes/capturas/inicio.webp" alt="The start screen of qode.cli">

1. Press Enter. null explains the screen to you.
2. Connect a provider with `/login` and choose the model with `/model`.
3. Type what you need.

[First steps, in detail](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/en/getting-started/first-steps.md).

## Features

### Review what the AI changed

`Ctrl+R` shows, full screen, everything not yet committed, with the whole file and what was added and removed. You can edit it right there. [Review changes](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/en/guide/changes.md)

<img src="imagenes/capturas/cambios.webp" alt="The changes view, with the list of files and what was added and removed">

### Understand the code, with null

null is the agent that helps you review the code the AI generates. Press `Ctrl+N` and it goes through the changes of a file, telling you what the AI did in each part.

<img src="imagenes/capturas/cambios-null.webp" alt="null offers to explain the changes of the AI">

Or select the lines you don't understand, and it explains just those. Then you can ask it questions. [null, your guide](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/en/guide/null.md)

<img src="imagenes/capturas/null-explica.webp" alt="null explains the lines the user selected">

### Learn while you use it

What is an agent? And a token, a skill or an MCP server? Press `Ctrl+H`, choose a topic and null teaches it to you in person, on the screen, while you keep using qode.cli. Or ask it your own question. [The help](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/en/guide/null.md#it-teaches-you)

<img src="imagenes/capturas/ayuda.webp" alt="null's help, with the topics it teaches: the basics, using qode.cli and extending the agent" width="420">

### Your editor and lazygit, one key away

Open any change in Neovim, VS Code, Helix… with `Ctrl+E`, and choose which one with `/editor`. `Alt+G` opens [lazygit](https://github.com/jesseduffield/lazygit) for commits, branches and history. [Your editor and lazygit](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/en/guide/editor-and-git.md)

| Your editor | lazygit |
|---|---|
| <img src="imagenes/capturas/editor.webp" alt="The panel to choose your editor"> | <img src="imagenes/capturas/lazygit.webp" alt="lazygit open from qode.cli"> |

### Processes and tasks in sight

<img src="imagenes/capturas/paneles.webp" alt="The side panels: status, changes, processes and tasks" width="420">

The side panels show what is running in the background, such as a local server, and the steps of the plan as they are completed. `Alt+S` pauses, resumes or ends a process. [Processes and tasks](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/en/guide/processes-and-tasks.md)

### Permissions and modes

`Shift+Tab` changes how much freedom the agent has:

| Mode | What it does |
|---|---|
| **Plan** | Investigates and proposes, without changing anything |
| **Manual** | Asks before editing or running commands |
| **Auto** | Edits the project without asking; still asks for commands |

Dangerous commands, files with keys and anything outside the project always ask. It is a guide, not a sandbox: review what you approve. [Modes and permissions](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/en/guide/modes-and-permissions.md)

### And when you close, a summary

<img src="imagenes/capturas/despedida.webp" alt="The farewell of null, with the summary of the session" width="720">

Time, tools, cost and tokens, and the command to resume where you were. [Sessions](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/en/guide/sessions.md)

## Essential shortcuts

| Key | What it does |
|---|---|
| `Ctrl+P` | All the commands |
| `Ctrl+K` | All the shortcuts |
| `Ctrl+H` | Help with null |
| `Shift+Tab` | Switch mode |
| `Ctrl+R` | Review the changes |
| `Alt+R` | Sessions |
| `Esc` | Stop the agent |
| `Ctrl+D` | Exit |

[All the shortcuts](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/en/reference/shortcuts.md) · [All the commands](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/en/reference/commands.md)

## Documentation

| | |
|---|---|
| [**Getting started**](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/README.md#getting-started) | Installation, first steps and configuration |
| [**Guide**](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/README.md#guide) | Each part of qode.cli, with screenshots |
| [**Reference**](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/README.md#reference) | Shortcuts, commands and command line |
| [**The project**](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/docs/README.md#the-project) | How it works and how it is versioned |
| [**Changelog**](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/CHANGELOG.md) | What changed in each version |

## Roadmap

- Publish qode.cli as an npm package (`npm install -g`).
- More features as pi extensions, such as subagents.

## Contributing

Issues and suggestions are welcome [on GitHub](https://github.com/cesarmiguelvillegasflores/qode.cli/issues). The `main` branch only holds what is needed to use qode.cli; development happens in `dev`. See the [contributing guide](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/CONTRIBUTING.md).

## Credits

- [pi](https://github.com/earendil-works/pi) by Earendil Works (MIT), on which qode.cli is built.
- Except for its own two, the themes are adaptations of the palettes of Catppuccin, Dracula, Everforest, Gruvbox, Kanagawa, Nord, One Dark, Rosé Pine and Tokyo Night, all credit to their authors.

## License

[MIT](LICENSE) © 2026 Cesar Miguel Villegas Flores
