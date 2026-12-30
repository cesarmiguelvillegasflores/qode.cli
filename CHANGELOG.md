# Changelog

[Español](CHANGELOG.es.md)

Everything notable that changed in each version of qode.cli. It follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [semantic versioning](https://semver.org/). The versions before 0.5.0 were numbered afterwards, from each upload to `main`.

## [0.8.0] - 2026-12-30

### Added

- Searching skills.sh, stopping on a result shows its `SKILL.md` on the right, without downloading the skill.
- `/qode:browser` shows the window of the browser the agent uses through Playwright, or hides it.

### Changed

- Playwright's browser is hidden unless you show it with `/qode:browser`.
- To check a page, the agent is told to reuse a single browser, take the screenshots itself and close it, while subagents only read them: each browser can take about half a gigabyte.

### Fixed

- A subagent that has finished no longer keeps its conversation in memory; its screen reads it from disk.
- Playwright's MCP server works without Google Chrome: it uses your Chromium.

## [0.7.1] - 2026-12-28

### Added

- The menus of the skills, MCP and plugins screens open centered over them, not in the chat where the agent is working.
- The question about deleting a task's worktree comes back after reviewing its changes.
- What qode.cli asks on its own, such as what to do with a finished task, is asked at the bottom of the chat.
- With a question or permission waiting, you can open lazygit and the changes, skills and MCP, agents, processes and documentation screens; the question is there when you come back.
- Integrating tasks can be asked for in the chat, one or several: qode.cli asks and merges, and the agent does not merge by itself.
- After integrating a task, the agent checks that `dev` still works; if it does not, fix it there or undo the integration.
- Passing `dev` to `main`, from `/qode:work` or the chat: it shows the commits first and never happens on its own.
- With another qode open in the same folder, qode.cli warns before committing there and keeps its worktree.

### Fixed

- Auto mode blocks ordinary work much less: what its reviewer would block, it now reads a second time, reasoning before it decides. It also asks you after 20 blocks in a session, not only after 3 in a row.
- Auto mode no longer blocks what you approved in a question: its reviewer now reads the question and the option you chose, not only its title.
- An integration that does not go through says why and which files are in the way, also to the agent. Files that are not in git but identical to the branch's can be replaced.

### Changed

- The worktree of a large task is made inside the project, in `.qode/worktrees/`, which git is told to ignore. The ones made before, next to the project, keep working.
- With files that are not committed, a large task lists them and asks whether to commit them before creating its worktree or to leave them out.

## [0.7.0] - 2026-12-27

### Added

- The changes view lists what you have to review and what you already did (Alt+V marks a file, Alt+T all), so the agent's commits do not take a large task's changes away before you see them. Each branch has its own list, kept apart inside `.git`, where nothing pushes it.
- The size of a task can be expanded with Ctrl+O: a longer explanation and how each question was answered.
- In a folder without git, qode.cli offers to create it when you first open it, with a first commit and the branches `main` and `dev`; secrets and dependencies stay out, and your name and email are kept in that project only.
- A large task that starts on `main` or `master` recommends working on `dev`.
- When a large task in its own branch is done, qode.cli offers to improve something or to integrate it into `dev` or another branch, and then to delete its worktree and branch. Also later, from `/qode:work`. It never pushes.

### Fixed

- The tasks panel of a large task advances step by step: the agent can no longer do all the work and mark every step done at the end.
- A task sized as large can no longer be lowered to small by sizing it again.
- A high risk task is no longer closed by a verifier that found problems or could not check it: it has to approve it.
- Files about authorization, tokens and sessions count as security.
- Sessions of a deleted worktree stay in the sessions panel, and opening one goes on with it in the main folder.
- The sessions panel also lists those of the project's other worktrees, with their branch: a conversation that moved to a worktree was not found from the main folder.
- A large task offers a new branch also when the project works on a single one (working here comes first), and says why when it cannot offer it.

### Changed

- pi is now 1.12.0, which fixes a denial of service in how it reads version ranges (`semver`).
- Next to «Small task» or «Large task», the model now says why it decided so.
- A large task starts in plan mode by itself, also from manual mode, and the plan you approve is written into its task document, whose tasks are the plan's steps.
- The workflow's rules say what to do when a tool is missing and give examples of small and large tasks.
- The workflow's rules are clearer about some things: the model reuses what the project has, mentions other problems instead of fixing them, judges risk apart from size, reproduces a bug before fixing it, and ends each change saying apart what it did, what it checked and what is pending.

## [0.6.0] - 2026-12-26

### Added

- qode.cli is ready to be installed as an npm package: it carries only what running it needs, already built, with the tested version of pi, and each release is published in the repository's Packages section.
- The agent searches the web (through Exa, no account needed) and reads web pages. Reading a page asks, or is reviewed in auto mode. If you already have `web_search` or `web_fetch` tools, yours are used.
- In `/help`, «Skills», «MCP servers» and «Extensions and packages» open their own list: what they are, how to install or create them, null's lesson, and yours.
- Screens for skills (`/qode:skills`), MCP servers (`/qode:mcp`) and plugins (`/qode:plugins`), switched with `Tab` (`Alt+E`): yours, to turn off or remove, and below what you can get.
- MCP servers added with `Enter` (Expo, Sentry, Linear, Notion, Vercel, Supabase, Stripe, Canva, GitHub, Context7, Playwright and more) or searched in the official registry. Your browser opens if it needs your account; whatever else it needs (a token, a header, part of its address) is asked for, secrets typed hidden. Any other server is added by pasting its URL. It can be used at once, without `/reload`, and each says how many tools it gives or why none, and lets you see which they are and what each does.
- Anthropic's skills and a search of skills.sh: only that skill is downloaded, and you look at it before installing it.
- The most downloaded plugins of npm and a search of them.
- Anthropic's `skill-creator` skill comes with qode.cli (Apache 2.0): ask it for a skill in your own words.
- A documentation screen (`Alt+H`, `/qode:docs`) that shows the same pages as GitHub inside the terminal, in your language, with new pages on what ODD, skills, MCP servers and extensions are.
- A workflow for the model (ODD): it asks about each decision of yours instead of assuming it, sizes each task before changing anything, verifies it and ends with what is pending and its risk. Edits and commands that change something are refused until the request is sized, and a large task needs its task document first. `/qode:workflow` turns it off.
- Large tasks get a branch and folder of their own, if you want, and a task document (`odd/tasks/<name>.md`) with your requirements, the tasks and the proof of each, the risk and a log. The TASKS panel follows it.
- `/qode:work` sees, opens and continues those documents from any worktree, and null tells you on opening if one is unfinished.
- Explorer subagents: qode.cli can send several assistants that only read, each with one question, and get their reports. You see what each one does and spends.
- In `/help`, «The qode workflow» opens a list of its own: a lesson on each part (ODD, subagents, models and profiles, code review, pull requests), the guides the AI follows to read in your language, and your own rules.
- Your own rules: what you write in `~/.pi/agent/qode-rules.md`, in any language, is sent with every request and wins over the workflow. The guides the model follows also have a Spanish copy.
- Before pushing or opening a pull request, the model measures the change: above some 400 written lines it asks whether to split it into chained pull requests.
- `/qode:review`: four subagents that only read look for risks, reliability, resilience and readability problems in your changes.
- A large task of high risk is not closed until a verifier has checked it, unless you say so.
- Writer subagents, which edit only the files and folders they are given, and a verifier subagent, which checks a change and edits nothing.
- `/qode:profiles`: choose the model, how much it thinks and a backup model for the main agent and each kind of subagent, with Quality, Balanced and Saving profiles made from your account's models, kept for the conversation, as your default or for one project.
- Each kind of subagent has a null of its own color (a small image on kitty) that leaves the chat for the new SUBAGENTS panel, and a screen (`Alt+W`, `/qode:agents`) to follow what your agent and its subagents do, in this session or in all those of the project.
- The agent can launch a slow command or a server, carry on with something else and be told by itself when it ends, with the same permissions as any command.

### Changed

- The STATS panel shows the first three MCP servers and plugins, with `Alt+E` (or a click) to see all of them, set apart from the session.
- A plugin that brings several extensions is one in the screen of plugins too, under the same name as in STATS.
- After a plan you choose to carry it out in auto or manual mode, or write what to improve and get it again.
- Dictate the message with your voice (`Alt+M` or `/qode:voice`), transcribed on your computer.
- Pasted images show a thumbnail above the chat before you send them.
- qode.cli sounds when the agent asks you for something and when it finishes; `/qode:sound` turns it off.
- The up arrow also recalls what you wrote in earlier sessions of the project.
- The STATS panel says which profile is in use.
- The subagents screen says which model each agent uses and how much it thinks.
- The agent can ask you questions with several answers: mark as many as you want, add your own and send them.
- When the agent asks you something, the first option is marked as recommended and you write your own answer directly in the last row, instead of choosing «Other answer…» first.
- qode.cli now starts in auto mode, and auto mode no longer asks: besides editing the project, it runs commands and everything else after a second model has checked them, and blocks what could do harm. Manual mode asks as before (Shift+Tab). Without an interface nothing changes.
- The welcome tour now explains the SUBAGENTS panel, and help and documentation speak of `AGENTS.md`, the project's notes for any model.
- The names that were in Spanish for everyone are now in English: the topics of `/help` (`/help context`), and the files of saved permissions and plan usage (`qode-permissions.json`, `qode-usage.json`). A `qode-permisos.json` you already have keeps working.

## [0.5.0] - 2026-12-25

Understand and control what the AI does: a full-screen changes view with null explaining the code, your own editor, lazygit and the background processes.

### Added

- Full-screen changes view (`Ctrl+R`): files by worktree, the whole file with what was added and removed, selection and editing in place.
- null explains the changes of a file, or the lines you select, and answers questions about them (`Ctrl+N`).
- Your own editor: `Ctrl+E` in the changes, `Ctrl+G` in the chat and `/editor` to choose it.
- lazygit inside qode.cli (`Alt+G`), with how to install it if you don't have it.
- PROCESSES panel, and `Alt+S` to pause, resume or end what is running in the background, on Linux, macOS and Windows.
- Permissions per command, which can be remembered for the project and removed with `/permissions`, and `--allow` for `-p`.
- The agent asks with options when it has a doubt, and writes down the steps of long work even without a plan.
- Pasted images show as `[Image 1]` and are sent with the message.
- It offers to create the git repository if the folder has none.
- Documentation by sections, with screenshots, in English and Spanish.

### Changed

- The side panels are fixed, wider and start at the top: STATS, CHANGES, PROCESSES and TASKS. Sessions open in the center with `Alt+R`.
- The CHANGES panel shows only the last 5 files not yet committed.
- It asks before stopping the agent to change sessions.

### Fixed

- The options of a permission are always visible, even with a long command.
- `Ctrl+G` no longer leaves the conversation in the terminal when closing.
- pi's new version notice no longer appears.

## [0.4.1] - 2026-12-24

### Changed

- The side column is centered on the whole screen.
- null, the logo and the language buttons, in the README.

## [0.4.0] - 2026-12-24

Modes, side panels and an editor.

### Added

- Plan, manual and auto modes (`Shift+Tab`). The steps of an approved plan become tasks.
- Side panels: status, tasks, sessions and changes.
- Review of uncommitted changes (`Ctrl+R`) and a built-in file editor.
- Welcome in which null explains the whole screen, and a farewell with the summary of the session.
- Qode Theme Dark and Qode Theme Light.
- Answer speed in the top bar, and thinking level with `Shift+↑` and `Shift+↓`.
- `grep`, `find` and `ls` turned on, to search without asking for permission.

### Changed

- null is always beside the chat and acts out what the agent is doing.

## [0.3.0] - 2026-12-23

qode.cli gets its own look, and null arrives. First version published as open source.

### Added

- Start screen with the pixel art logo, and a fixed top bar with context, cost and plan usage.
- null, the pet, with a guided tour and lessons on each topic (`Ctrl+H`).
- Themes with `/theme`.
- English and Spanish with `/language`.
- Command menu (`Ctrl+P`) and shortcuts panel (`Ctrl+K`). Every menu opens in the center.
- `/clear` to start an empty chat.
- README and MIT license.

## [0.2.0] - 2026-12-22

qode.cli starts using pi's interface, with its own permissions.

### Added

- pi's interface, with its sessions, models and commands.
- The agent can edit files and run commands, always with your confirmation and showing the changes first.
- Dangerous commands and anything outside the project always ask.

## [0.1.0] - 2026-12-22

The first version: a chat with an AI model in the terminal.

### Added

- `qode` command, with `--version`.
- Interactive chat connected to an AI model, with `/help` and `/tools`.
- Tools to read the files of the project.

[0.8.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.7.1...v0.8.0
[0.7.1]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.4.1...v0.5.0
[0.4.1]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/cesarmiguelvillegasflores/qode.cli/releases/tag/v0.1.0
