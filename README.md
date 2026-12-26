<div align="center">

<h1><picture><source media="(prefers-color-scheme: dark)" srcset="imagenes/logo-oscuro.svg"><img alt="qode.cli" src="imagenes/logo-claro.svg" width="420"></picture></h1>

<p><strong>A coding agent that lives in your terminal</strong></p>

<a href="README.md"><picture><source media="(prefers-color-scheme: dark)" srcset="imagenes/idioma-en-activo-oscuro.svg"><img alt="English" src="imagenes/idioma-en-activo-claro.svg"></picture></a>
<a href="README.es.md"><picture><source media="(prefers-color-scheme: dark)" srcset="imagenes/idioma-es-oscuro.svg"><img alt="Español" src="imagenes/idioma-es-claro.svg"></picture></a>

</div>

You ask, and it reads, runs and edits the code of your project, asking you before it touches anything unless you give it more freedom.

> [!WARNING]
> **qode.cli is in active development.** It works and is used daily, but commands, shortcuts, texts and configuration may change without notice. There are no releases or npm package yet: for now you run it from a clone of this repository.

## Agent or harness?

Both, depending on where you look from:

- **To use it, it is a coding agent**: you describe what you need, and it investigates, proposes and changes your code.
- **Inside, it is a harness**: the program around an AI model that gives it tools, permissions, modes, sessions and an interface. You bring the model, from the provider you prefer.

qode.cli is built on [pi](https://github.com/earendil-works/pi), which provides the agent loop, model access, tools, sessions and the base of the interface. It is not a fork: it opens pi with its own set of extensions on top, so pi's flags, subcommands and slash commands also work in qode.cli.

## Requirements

- [Node.js](https://nodejs.org/) **22.19 or newer** (24 LTS or newer recommended). Node runs qode.cli's TypeScript directly: there is nothing to build.
- [git](https://git-scm.com/).
- An account with a model provider supported by pi: an Anthropic (Claude) or ChatGPT subscription, an API key (Anthropic, OpenAI, Gemini, OpenRouter…), or a local or OpenAI-compatible endpoint.

## Installation

```bash
git clone https://github.com/cesarmiguelvillegasflores/qode.cli.git
cd qode.cli
npm install --omit=dev
npm link
```

`npm link` makes the `qode` command available everywhere. If you prefer not to link it, run `node src/cli.ts` from that folder.

npm may warn that `protobufjs` has an install script that was not run; qode.cli does not need it.

## Getting started

Open qode.cli in the folder of the project you want to work on:

```bash
cd ~/my-project
qode
```

The first time:

1. Press Enter to open the chat. null, qode.cli's pet, explains the screen: Enter goes on and `Esc` skips it.
2. Run `/login` to sign in with a subscription or add an API key (or set `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`… before starting).
3. Run `/model` to choose the model.
4. Type what you need and press Enter.

Other ways to start it:

```bash
qode "explain the structure of this project"   # open with a message already sent
qode -p "what does src/cli.ts do?"             # print the answer and exit (read-only)
qode -c                                        # continue the last session in this folder
qode -v                                        # qode.cli's version
qode --help                                    # every option (pi's)
```

## Modes and permissions

`Shift+Tab` or `/mode` chooses how much freedom the agent has. Every session starts in manual.

| | Plan | Manual | Auto |
|---|---|---|---|
| Read and search | yes | yes | yes |
| Edit files of the project | no | asks | yes |
| Read-only commands (`git status`) | yes | yes | yes |
| Other commands (`npm test`) | no | asks | asks |
| Edit files outside the project | no | always asks | always asks |
| Dangerous commands (`rm -rf`) | no | always asks | always asks |
| Files with keys (`.env`, private keys) | read: always asks | always asks | always asks |
| MCP servers and other extensions | always asks | asks | asks |

- **When it asks**, it shows exactly what it is going to do, and you allow it once, for this session, always in this project (commands and other tools), or block it. "Always asks" means it can only be allowed once, and no saved permission skips it.
- **A permission covers that command, not all of bash**: allowing `npm test` does not allow `npm publish`. For known subcommands (`git commit`, `npm run build`, `cargo test`…) the prefix is remembered; otherwise, the exact command.
- **Saved permissions** are listed and removed with `/permissions`. You can also write rules that forbid in `qode-permisos.json`.
- **Editing files and running commands are separate permissions**: allowing edits never allows commands.
- **Changes to `.git` and `.pi` always ask**, also in auto mode, because they can run code.
- **When it has a doubt** that only you can settle, it asks you with options to choose from, or you write your own answer.
- **In plan mode** the agent investigates and shows you a plan. Approve it to carry on in manual or auto mode, or keep planning. Its steps become the todos.
- **Tasks**: in work with several steps, with or without a plan, the agent writes them down and ticks them off as it goes.
- **Without an interface** (`-p`, JSON mode, piped input or output), everything that needs permission is blocked, so those modes are read-only. The exceptions are the saved permissions and what `--allow` lists: `qode -p --allow "edit,npm test" "fix the tests"` (`edit` means editing inside the project; `npm test *` accepts more arguments).

> [!IMPORTANT]
> Recognizing dangerous commands and files with keys is a guide, not a sandbox: a command or script you approve can read or write anything your user can.

## Features

### Interface

- **Top bar**: folder, branch, model and thinking level, plus what you have consumed: context, cost, answer speed (tokens per second) and your plan's usage with when it resets (Anthropic, ChatGPT/Codex and OpenRouter).
- **Side panels**, in terminals of at least 114 columns and 21 rows.
  - **STATS**: project, path, branch, model, mode, the current session (click it to open the sessions), and your MCP servers and plugins (`●` ready, `◐` connecting, `○` unavailable).
  - **CHANGES**: the last 5 files changed and not yet committed, with `✦` on the ones the agent edited in this session. `Ctrl+R` shows them all.
  - **PROCESSES**: the commands of this project that keep running in the background, such as a local server, and for how long. It only appears while there are any (Linux only). With `Alt+S`, or a click, you can pause them, resume them or end them.
  - **TASKS**: the steps of the current work or of the approved plan. It only appears while there are steps.
- **Sessions** (`Alt+R`): your conversations in this project, in a centered panel. Enter opens the chosen one and `Tab` renames it.
- **Command menu** (`Ctrl+P`) and **shortcuts panel** (`Ctrl+K`): everything you can do, searchable and runnable from the list.
- **Centered menus**: `/settings`, `/model`, `/resume`, `/mcp`… open over the conversation instead of replacing the chat.

### null and the help

- **null works with the agent**: the chat's border says whether it is thinking, exploring, building, running or connecting, and null acts it out beside it.
- **Help** (`Ctrl+H` or `/help`): pick a topic and null teaches it in person while you keep using qode.cli, or ask your model a free question about pi and qode.cli.
- **Welcome** (`/welcome`): null explains the whole screen again.
- **Session summary**: when you close qode.cli, null says goodbye with what you did (time, messages, tools, model, cost and tokens) and the command to resume the session. To have the conversation left in your terminal instead, set the fullscreen exit output to `transcript` in `/settings`.

### Changes and editor

- **Review changes** (`Ctrl+R` or `/qode:changes`): full screen, the files not yet committed in git, whoever changed them, by worktree (branch and folder), next to the whole chosen file, with what was added and removed. `Enter` goes to the file, to move around it, select with `Shift` or the mouse, jump between changes with `[` `]` and edit it right there with `E`; in the list, `Tab` edits. If the folder has no git repository, it offers to create one.
- **null explains the changes**: press `Ctrl+N` on a file, or after selecting some lines in it, and null goes to them and tells you what the AI did there, balloon by balloon. Then you can ask it a question with `P`. It uses your current model, apart from the conversation.
- **Your own editor** (`Ctrl+E` in the changes): opens the file at the line you are on in Neovim, LazyVim, Vim, Helix, VS Code, Zed… and brings you back with the changes up to date. By default it is your system's (`$VISUAL` or `$EDITOR`); `/editor` lists the installed ones, and lets you always use yours instead of qode.cli's. `Ctrl+G` in the chat writes your message in it too.
- **lazygit** (`Alt+G`, `/lazygit` or a click on the branch in STATS): commits, branches, push, conflicts and history with [lazygit](https://github.com/jesseduffield/lazygit), over the whole terminal; `q` returns to qode.cli. It is a separate program: if you don't have it, qode.cli shows the command to install it on your system.
- **Built-in editor**: syntax colors, selection with the keyboard or the mouse, copy and paste, and undo. `Ctrl+S` saves and `Esc` closes, asking first if anything is unsaved.
  - If the agent or another program changed the file meanwhile, it asks before overwriting it.
  - Your next message tells the agent which files you edited.
  - It does not open binary files, files that are not UTF-8 or files over 1 MB.
- **Search without interruptions**: qode.cli turns on pi's `grep`, `find` and `ls` tools, so the agent does not need a command, and your permission, for each search. Choose the tools yourself with pi's `defaultTools` setting (`["-grep"]` removes one, a list of names replaces them all) or with `--tools` and `--exclude-tools`.

### Customization

- **Themes** (`/theme`), with live preview: Qode Theme Dark and Light, Catppuccin (Latte, Frappé, Macchiato, Mocha), Dracula, Everforest, Gruvbox, Kanagawa, Nord, One Dark, Rosé Pine and Tokyo Night, plus `system`, which follows your terminal.
- **Language** (`/language en|es`): qode.cli's own text in English or Spanish. By default it follows your system's language. pi's menus and notices stay in English.
- **Thinking level** (`Shift+↑` and `Shift+↓`): how much the model thinks before answering, among the levels it supports.

## Keys and commands

| Key / command | What it does |
|---|---|
| `Ctrl+P` | Command menu |
| `Ctrl+K`, `F1` | Shortcuts panel (also `/hotkeys`) |
| `Ctrl+H` | Help with null (also `/help [topic]`) |
| `Shift+Tab` | Switch mode: manual, auto or plan (also `/mode`) |
| `Shift+↑`, `Shift+↓` | Raise or lower the thinking level |
| `Ctrl+R` | Review and edit uncommitted changes (also `/qode:changes`) |
| `Ctrl+N` | In the changes, ask null to explain the file or the selected lines |
| `Ctrl+E` | In the changes, open the file in your editor |
| `Alt+G` | Open lazygit (also `/lazygit`) |
| `Alt+A` | Choose a change in the Changes panel (also `/qode:changes-panel`) |
| `Ctrl+V` | Paste a copied image: it shows as `[Image 1]` and is sent with your message |
| `Alt+S` | Pause, resume or end the background processes (also `/qode:processes`) |
| `Alt+R` | Open or rename a session (also `/qode:sessions`) |
| `Esc` | Stop the agent |
| `Ctrl+D` | Exit |
| `/login` | Connect a model provider |
| `/model` | Choose the model |
| `/permissions` | See and remove the saved permissions |
| `Ctrl+G` | Write the message in your editor |
| `/editor` | Choose your editor |
| `/theme [name]` | Choose the theme |
| `/language [en\|es]` | Change qode.cli's language |
| `/clear` | New, empty chat (the previous one stays saved) |
| `/resume` | Go back to a previous session |
| `/welcome` | See the welcome again |
| `/settings` | pi's settings |

Pi's own shortcuts and commands also work; the shortcuts panel and the command menu list them.

## Configuration and data

qode.cli uses pi's agent directory, `~/.pi/agent` (or the one in `PI_CODING_AGENT_DIR`). If you already use pi, qode.cli shares its credentials, models, settings, extensions and sessions. qode.cli adds three files there:

- `qode.json`: the language chosen with `/language`, the editor chosen with `/editor` and whether you have seen the welcome.
- `qode-uso.json`: the last known usage of your plans, so the top bar shows it as soon as qode.cli opens.
- `qode-permisos.json`: the permissions you saved, per project, and the rules that forbid. It is never read from the project itself. It takes `allow` and `deny`, each with `bash` (commands) and `tools`, at the top for every project or inside `projects`.

Sessions are saved there too, unless you start with `--no-session`. Like pi, qode.cli loads context files such as `AGENTS.md` or `CLAUDE.md` from the project you open it in.

## Update and uninstall

To update, from the folder where you cloned it:

```bash
git pull
npm install --omit=dev
```

To uninstall, remove the command and then delete that folder:

```bash
npm unlink -g qode.cli
```

Your sessions and configuration stay in pi's agent directory.

## Roadmap

- Publish qode.cli as an npm package (`npm install -g`).
- More features as pi extensions, such as subagents.

## Contributing

Issues and suggestions are welcome [on GitHub](https://github.com/cesarmiguelvillegasflores/qode.cli/issues). The `main` branch only holds what is needed to use qode.cli; development, with the tests and the technical documentation, happens in `dev`. See the [contributing guide](https://github.com/cesarmiguelvillegasflores/qode.cli/blob/dev/CONTRIBUTING.md).

## Credits

- [pi](https://github.com/earendil-works/pi) by Earendil Works (MIT), on which qode.cli is built.
- Except for its own two, the themes are qode.cli's adaptations of the palettes of Catppuccin, Dracula, Everforest, Gruvbox, Kanagawa, Nord, One Dark, Rosé Pine and Tokyo Night, all credit to their authors.

## License

[MIT](LICENSE) © 2026 Cesar Miguel Villegas Flores
