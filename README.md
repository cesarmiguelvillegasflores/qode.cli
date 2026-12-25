# qode.cli

A coding agent that lives in your terminal. You ask, and it reads, runs and edits the code of your project — asking you first before it touches anything, unless you give it more freedom.

> [!WARNING]
> **qode.cli is in active development.** It works and is used daily, but commands, shortcuts, texts and configuration may change without notice between commits. There are no releases or npm package yet: for now you run it from a clone of this repository.

qode.cli is built on [pi](https://github.com/earendil-works/pi) (`@earendil-works/pi-coding-agent`), which provides the interface, the agent loop, model access, tools and sessions. qode.cli is not a fork: it opens pi with its own set of extensions on top, so every pi flag, subcommand and slash command also works in qode.cli.

## What qode.cli adds

- **Three modes.** `Shift+Tab` or `/mode` chooses how much freedom the agent has; the line below the chat shows it. Every session starts in manual.

  | | Plan | Manual | Auto |
  |---|---|---|---|
  | Read and search | yes | yes | yes |
  | Edit files of the project | no | asks | yes |
  | Read-only commands (`git status`) | yes | asks | asks |
  | Other commands (`npm test`) | no | asks | asks |
  | Edit files outside the project | no | always asks | always asks |
  | Dangerous commands (`rm -rf`) | no | always asks | always asks |
  | Files with keys (`.env`, private keys) | read: always asks | always asks | always asks |
  | MCP servers and other extensions | always asks | asks | asks |

  In plan mode the agent investigates and shows you a plan; approve it to carry on in manual or auto mode, or keep planning. The steps of the approved plan become the todos, which the agent ticks off as it goes; `/resume` keeps them.
- **Side panels**, in their own column on the right of the conversation and the chat, in terminals of at least 110 columns and 20 rows. **Status** shows the project, branch, model with its thinking level, mode, and your MCP servers and plugins with their state (`●` ready, `◐` connecting, `○` unavailable). **Todos** shows the steps of the approved plan, or how to get them while there is none. **Changes** lists the files the agent edited in this session, marked `✦`, and then everything else not yet committed. Click one, or press `Alt+A` and choose, to see what changed and edit it. **Sessions** lists your conversations in this project: click one, or press `Alt+R` and choose with the arrows and Enter, to switch to it. Each panel collapses on its own (its shortcut, or a click on its title) into an icon in a narrow bar on the right edge, until you expand it again; when they don't all fit, the ones that don't wait there too.
- **Changes** (`Ctrl+R` or `/qode:changes`): every file not yet committed in git, whoever changed it, with the diff of each one. Press `E`, or click it, on a diff to edit the file; in the list, `Tab` edits it directly.
- **Editor**: opens files from the Changes panel or the changes view without leaving qode.cli, with syntax colors, selection with the keyboard or the mouse, copy and paste, and undo. `Ctrl+S` saves and `Esc` closes, asking first if there is anything unsaved. If the agent or another program changed the file meanwhile, it asks before overwriting it, and your next message tells the agent which files you edited. It does not open binary files, files that are not UTF-8 or files over 1 MB.
- **Permissions.** In manual mode, reading and searching (`read`, `grep`, `find`, `ls`) run freely. Anything else — writing files, running commands, tools from other extensions or MCP servers — shows exactly what it will do and asks: allow once, allow for this session, or block.
  - Writing files and running commands are separate permissions: allowing edits never allows `bash`.
  - Writes outside the project folder, and commands that look dangerous (`rm -rf`, `git push --force`, `sudo`…), always ask, even if you allowed the tool for the session. So do changes to `.git` and `.pi`, which can run code, also in auto mode.
  - Recognizing commands and files with keys is a guide, not a sandbox: a script you approve can read or write anything.
  - Without an interface (`-p`, JSON mode, piped input or output) everything that needs permission is blocked, so those modes are read-only.
- **Search without interruptions.** pi ships `grep`, `find` and `ls` turned off, so the model searches with `bash`, which asks every time. qode.cli turns them on and tells the model to prefer them. To choose the tools yourself, use pi's `defaultTools` setting (`["-grep"]` removes one, a list of names replaces them all) or `--tools` and `--exclude-tools`.
- **Start screen** with null, qode.cli's pet, and a summary of the version, folder, git branch and active tools. Press Enter and the chat appears, with null always by its side.
- **null works with the agent**: while it works, the chat's border says what it is doing — thinking, exploring, building, running or connecting — and null, beside it, acts it out with a thought bubble, a magnifying glass, a pickaxe, a keyboard or a plug.
- **Top bar** with the folder, branch, model and thinking level (in a color that changes with it), plus what you have consumed: context, cost, answer speed (tokens per second) and your plan's usage windows (Anthropic, ChatGPT/Codex and OpenRouter) with when each resets.
- **Welcome** the first time you use it, in which null explains the whole screen: the folder, branch, model and thinking level, the context, cost and plan usage, the shortcuts and the chat (`/welcome` to see it again).
- **Help with null** (`Ctrl+H` or `/help`): null opens a speech balloon right where it is; pick a topic and it teaches it in person while you keep using qode.cli, or ask your model a free question about pi and qode.cli.
- **Thinking level** with `Shift+↑` and `Shift+↓`: how much the model thinks before answering, among the levels it supports.
- **Command menu** (`Ctrl+P`): every command grouped and searchable, with its shortcut.
- **Shortcuts panel** (`Ctrl+K`, `F1` or `/hotkeys`): every keyboard shortcut, searchable, and runnable from the list.
- **Panels:** pi's menus (`/settings`, `/model`, `/resume`, `/mcp`…) open in a centered panel instead of replacing the editor.
- **Themes** (`/theme`): qode.cli's own Qode Theme Dark and Qode Theme Light, and Catppuccin (Latte, Frappé, Macchiato, Mocha), Dracula, Everforest, Gruvbox, Kanagawa, Nord, One Dark, Rosé Pine and Tokyo Night, with live preview, plus pi's `system` theme that follows your terminal.
- **Languages** (`/language en|es`): qode.cli's own text in English or Spanish. By default it follows your system's language.
- **`/clear`** to start a clean chat; the previous session stays saved and `/resume` brings it back.
- **Session summary** when you close it: null says goodbye next to what you did (time, messages, tools, model, cost and tokens) and the command to resume the session. The conversation is no longer dumped into your terminal; to get that back, set the fullscreen exit output to `transcript` in `/settings`.

## Requirements

- [Node.js](https://nodejs.org/) **22.19 or newer** (24 LTS or newer recommended). qode.cli is written in TypeScript and runs directly with Node's built-in type stripping: there is no build step.
- [git](https://git-scm.com/).
- An account or API key with a model provider supported by pi: an Anthropic (Claude) or ChatGPT subscription, an API key (Anthropic, OpenAI, Gemini, OpenRouter…), or a local or OpenAI-compatible endpoint.

## Installation

```bash
git clone https://github.com/cesarmiguelvillegasflores/qode.cli.git
cd qode.cli
npm install
```

npm may warn that `protobufjs` has an install script that was not run; qode.cli does not need it.

You can now run it from that folder:

```bash
node src/cli.ts
```

To have a `qode` command available everywhere, link it once from the repository folder:

```bash
npm link
qode
```

The link points to your clone, so a `git pull` (followed by `npm install` if dependencies changed) updates it. `npm unlink -g qode.cli` removes it.

## Getting started

Open qode.cli in the folder of the project you want to work on:

```bash
cd ~/my-project
qode
```

The first time:

1. Press Enter to open the chat and run `/login` to sign in with a subscription or add an API key (or set `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`… before starting).
2. Run `/model` to choose the model.
3. Type what you need and press Enter.

Other ways to start it:

```bash
qode "explain the structure of this project"   # open with a message already sent
qode -p "what does src/cli.ts do?"             # print the answer and exit (read-only)
qode -c                                        # continue the last session in this folder
qode -v                                        # qode.cli's version
qode --help                                    # every option (pi's)
```

## Keys and commands

| Key / command          | What it does                                          |
| ---------------------- | ----------------------------------------------------- |
| `Ctrl+P`               | Command menu                                          |
| `Ctrl+K`, `F1`         | Shortcuts panel (also `/hotkeys`)                     |
| `Ctrl+H`               | Help with null (also `/help [topic]`)                 |
| `Shift+Tab`            | Switch mode: manual, auto or plan (also `/mode`)      |
| `Ctrl+R`               | Review and edit uncommitted changes (also `/qode:changes`)     |
| `Alt+S`, `Alt+T`       | Collapse or expand Status and Todos (also `/qode:status`, `/qode:todos`) |
| `Alt+A`                | Choose a change in the Changes panel (also `/qode:changes-panel`) |
| `Alt+R`                | Switch session in the Sessions panel (also `/qode:sessions`) |
| `Esc`                  | Stop the agent                                        |
| `Ctrl+D`               | Exit                                                  |
| `/model`               | Choose the model                                      |
| `/theme [name]`        | Choose the theme                                      |
| `/language [en\|es]`   | Change qode.cli's language                            |
| `/clear`               | New, empty chat (the previous one stays saved)        |
| `/resume`              | Go back to a previous session                         |
| `/welcome`             | See the welcome again                                 |
| `/settings`            | pi's settings                                         |

Pi's own shortcuts and commands also work; the shortcuts panel and the command menu list them.

## Configuration and data

qode.cli uses pi's agent directory, `~/.pi/agent` (or the one in `PI_CODING_AGENT_DIR`). If you already use pi, qode.cli shares its credentials, models, settings, extensions and sessions. qode.cli adds two files there:

- `qode.json`: the language chosen with `/language` and the side panels you left collapsed.
- `qode-uso.json`: the last known usage of your plans, so the top bar shows it as soon as qode.cli opens.

Sessions are saved there too, unless you start with `--no-session`. Like pi, qode.cli loads context files such as `AGENTS.md` or `CLAUDE.md` from the project you open it in.

## Development

```bash
npm run typecheck                            # tsc, including the tests
npm test                                     # every test in pruebas/
node --test pruebas/permisos/rutas.test.ts   # a single test file
node src/cli.ts                              # run qode.cli from the repository
```

- Each feature is a pi extension in its own folder in `src/extensiones/`, with its tests in the matching folder of `pruebas/`; code shared by several extensions lives in `src/comun/`. See [`docs/adr/0001-organizar-por-extensiones.md`](docs/adr/0001-organizar-por-extensiones.md) and [`CLAUDE.md`](CLAUDE.md) for the architecture in detail.
- Node runs the `.ts` files directly, so relative imports include the `.ts` extension, only erasable TypeScript syntax is allowed (no `enum`, no parameter properties) and type-only imports use `import type`.
- Identifiers and commit messages are in Spanish. User-facing text lives in each extension's `textos.ts`, in English and Spanish.

Issues and suggestions are welcome. Since the project is changing quickly, please open an issue to talk about larger changes before sending a pull request.

## Roadmap

- Publish qode.cli as an npm package (`npm install -g`).
- More features as pi extensions: tasks, subagents, a git status view…

## Credits

- [pi](https://github.com/earendil-works/pi) by Earendil Works (MIT), on which qode.cli is built.
- Except for its own two, the themes are qode.cli's adaptations of the palettes of Catppuccin, Dracula, Everforest, Gruvbox, Kanagawa, Nord, One Dark, Rosé Pine and Tokyo Night, all credit to their authors.

## License

[MIT](LICENSE) © 2026 Cesar Miguel Villegas Flores
