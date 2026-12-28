<div align="center">

<h1><picture><source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg"><img alt="qode.cli" src="assets/logo-light.svg" width="420"></picture></h1>

<p><strong>The coding agent that explains the code it writes</strong></p>

<a href="README.md"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/language-en-active-dark.svg"><img alt="English" src="assets/language-en-active-light.svg"></picture></a>
<a href="README.es.md"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/language-es-dark.svg"><img alt="Español" src="assets/language-es-light.svg"></picture></a>

</div>

qode.cli is a [pi](https://github.com/earendil-works/pi)-native workspace for AI-assisted development, bringing parallel coding agents, live tasks, Git diffs, permission controls, skills, MCP servers and plugins into one terminal interface. Powered by [Organic Driven Development (ODD)](docs/en/learn/odd.md), from [Gentleman Programming](https://github.com/Gentleman-Programming).

**AI writes code faster than you can understand it. With qode.cli, you don't fall behind.**

Ask for what you need and qode.cli builds it in your project, from the terminal. Then null, its guide, walks you through the changes and explains what the AI did in each part. Some lines you don't understand? Select them and ask. You move at the speed of AI, and the code is still yours.

<img src="assets/screenshots/session.webp" alt="A qode.cli session: the conversation, and beside it the status, the changes and the tasks">

<div align="center">

[Installation](#installation) · [Features](#features) · [Documentation](docs/README.md) · [Releases](https://github.com/cesarmiguelvillegasflores/qode.cli/releases) · [Contributing](#contributing)

</div>

> [!WARNING]
> **qode.cli is in active development.** It works and is used daily, but commands, shortcuts, texts and configuration may change between versions.

## Why qode.cli?

- **You understand what the AI writes**: null, its guide, explains the changes line by line, inside the terminal.
- **You are in control**: it shows exactly what it is going to do before doing it, and you decide how much freedom to give it.
- **You don't leave the terminal**: changes, editor, git, processes and tasks, in one place.
- **You choose the model**: Claude, ChatGPT, Gemini, OpenRouter or a local one.
- **In English and Spanish**.

For whoever uses it, it is a coding agent. Inside, it is a *harness*: the program that gives an AI model its tools, permissions and interface. It is built on [pi](https://github.com/earendil-works/pi), and pi's options and commands also work. [How it works](docs/en/project/how-it-works.md).

## Installation

You need [Node.js](https://nodejs.org/) 22.19 or newer, [git](https://git-scm.com/), and an account with a model provider or a local model. On Windows, also [Git for Windows](https://git-scm.com/download/win).

```bash
npm install -g qode.cli
```

To update it, run the same command with `qode.cli@latest`. You can also install it [from this repository](docs/en/getting-started/installation.md#from-the-repository). [More about the installation](docs/en/getting-started/installation.md).

## Getting started

```bash
cd ~/my-project
qode
```

<img src="assets/screenshots/startup.webp" alt="The start screen of qode.cli">

1. Press Enter. null explains the screen to you.
2. Connect a provider with `/login` and choose the model with `/model`.
3. Type what you need.

[First steps, in detail](docs/en/getting-started/first-steps.md).

## Features

### Review what the AI changed

`Ctrl+R` shows, full screen, everything not yet committed, with the whole file and what was added and removed. You can edit it right there. [Review changes](docs/en/guide/changes.md)

<img src="assets/screenshots/changes.webp" alt="The changes view, with the list of files and what was added and removed">

### Understand the code, with null

null is the agent that helps you review the code the AI generates. Press `Ctrl+N` and it goes through the changes of a file, telling you what the AI did in each part.

<img src="assets/screenshots/changes-null.webp" alt="null offers to explain the changes of the AI">

Or select the lines you don't understand, and it explains just those. Then you can ask it questions. [null, your guide](docs/en/guide/null.md)

<img src="assets/screenshots/null-explains.webp" alt="null points at a line the AI added and explains it">

### Learn while you use it

What is an agent? And a token, a skill or an MCP server? Press `Ctrl+H`, choose a topic and null teaches it to you in person, on the screen, while you keep using qode.cli. Or ask it your own question. [The help](docs/en/guide/null.md#it-teaches-you)

<img src="assets/screenshots/help.webp" alt="null's help, with the topics it teaches: the basics, using qode.cli and extending the agent" width="420">

### Your editor and lazygit, one key away

Open any change in Neovim, VS Code, Helix… with `Ctrl+E`, and choose which one with `/editor`. `Alt+G` opens [lazygit](https://github.com/jesseduffield/lazygit) for commits, branches and history. [Your editor and lazygit](docs/en/guide/editor-and-git.md)

| Your editor | lazygit |
|---|---|
| <img src="assets/screenshots/editor.webp" alt="The panel to choose your editor"> | <img src="assets/screenshots/lazygit.webp" alt="lazygit open from qode.cli"> |

### Processes and tasks in sight

<img src="assets/screenshots/panels.webp" alt="The side panels: status, changes, processes and tasks" width="420">

The side panels show what is running in the background, such as a local server, and the steps of the plan as they are completed. `Alt+S` pauses, resumes or ends a process. And the agent can launch something slow, carry on with something else and find out by itself when it ends. [Processes and tasks](docs/en/guide/processes-and-tasks.md)

### Effort that matches the task

A small change is just done. A large one is announced and its steps are agreed with you; it gets a task document with your requirements and, if you want, its own branch and folder, so you can continue it another day with `/qode:work`. Either way it is checked before saying it is done, and it ends with what is pending and its risk. It can send subagents: explorers that read, writers for separate parts, a verifier for risky changes and, with `/qode:review`, four reviewers. With `/qode:profiles` each one, and your agent, can use its own model. `/qode:workflow` turns it off. [Workflow](docs/en/guide/workflow.md)

### Subagents you can watch

Each one has a null of its own color. The panel says what each is doing, and `Alt+W` opens what they say and use; with `/qode:profiles` you choose the model of each.

<img src="assets/screenshots/agents.webp" alt="The subagents screen: an explorer, a writer, a verifier and a reviewer at work, each with its own color">

| Beside the chat | A model for each role |
|---|---|
| <img src="assets/screenshots/subagents.webp" alt="The SUBAGENTS panel beside the chat, with four subagents running"> | <img src="assets/screenshots/profiles.webp" alt="The profiles of models per role"> |

### Skills, MCP servers and plugins, from inside

`Alt+E` shows yours, to turn off or remove, and what you can get: add an MCP server with `Enter` (your browser opens if it needs your account), install a skill after reading it, or search plugins. A skill that writes skills comes included. [Skills](docs/en/learn/skills.md) · [MCP servers](docs/en/learn/mcp.md) · [Extensions](docs/en/learn/extensions.md)

<img src="assets/screenshots/mcp.webp" alt="The MCP screen: your server with its tools, and more to add">

| Skills | Plugins |
|---|---|
| <img src="assets/screenshots/skills.webp" alt="The skills screen"> | <img src="assets/screenshots/plugins.webp" alt="The plugins screen"> |

### The documentation, in the terminal

`Alt+H` shows these same pages without leaving qode.cli, in your language, including what ODD, a skill or an MCP server is.

<img src="assets/screenshots/docs.webp" alt="The documentation inside the terminal">

### Comfortable to use

Dictate with your voice (`Alt+M`), transcribed on your computer. Paste an image and see it before sending it. It sounds when it asks you something or finishes. The up arrow recalls what you wrote in earlier sessions. And after a plan you decide: carry it out, or say what to improve.

### Permissions and modes

`Shift+Tab` changes how much freedom the agent has:

| Mode | What it does |
|---|---|
| **Plan** | Investigates and proposes, without changing anything |
| **Manual** | Asks before editing or running commands |
| **Auto** | The default: does not ask; a second model checks what could do harm and blocks it |

In manual mode, dangerous commands, files with keys and anything outside the project always ask. Neither mode is a sandbox: both can be wrong. The agent can also search the web and read pages. [Modes and permissions](docs/en/guide/modes-and-permissions.md)

### And when you close, a summary

<img src="assets/screenshots/farewell.webp" alt="The farewell of null, with the summary of the session" width="720">

Time, tools, cost and tokens, and the command to resume where you were. [Sessions](docs/en/guide/sessions.md)

## Essential shortcuts

| Key | What it does |
|---|---|
| `Ctrl+P` | All the commands |
| `Ctrl+K` | All the shortcuts |
| `Ctrl+H` | Help with null |
| `Shift+Tab` | Switch mode |
| `Ctrl+R` | Review the changes |
| `Alt+R` | Sessions |
| `Alt+E` | Skills, MCP servers and plugins |
| `Alt+H` | The documentation |
| `Alt+W` | The subagents |
| `Esc` | Stop the agent |
| `Ctrl+D` | Exit |

[All the shortcuts](docs/en/reference/shortcuts.md) · [All the commands](docs/en/reference/commands.md)

## Documentation

| | |
|---|---|
| [**Getting started**](docs/README.md#getting-started) | Installation, first steps and configuration |
| [**Guide**](docs/README.md#guide) | Each part of qode.cli, with screenshots |
| [**Reference**](docs/README.md#reference) | Shortcuts, commands and command line |
| [**The project**](docs/README.md#the-project) | How it works and how it is versioned |
| [**Changelog**](CHANGELOG.md) | What changed in each version |

## Roadmap

- More features as pi extensions.

## Contributing

Issues and suggestions are welcome [on GitHub](https://github.com/cesarmiguelvillegasflores/qode.cli/issues). The `main` branch holds what is needed to use qode.cli and its documentation; development happens in `dev`. See the [contributing guide](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/CONTRIBUTING.md).

## Credits

- [pi](https://github.com/earendil-works/pi) by Earendil Works (MIT), on which qode.cli is built.
- [Gentleman Programming](https://github.com/Gentleman-Programming), by Alan Buscaglia, for Organic Driven Development (ODD), the [Gentle-AI](https://github.com/Gentleman-Programming/gentle-ai) methodology that the workflow of qode.cli and the organization of its `odd/` folder are based on, and for inspiring this project. Thank you!
- The bundled `skill-creator` skill is by Anthropic (Apache 2.0).
- Except for its own two, the themes are adaptations of the palettes of Catppuccin, Dracula, Everforest, Gruvbox, Kanagawa, Nord, One Dark, Rosé Pine and Tokyo Night, all credit to their authors.

## License

[MIT](LICENSE) © 2026 Cesar Miguel Villegas Flores
