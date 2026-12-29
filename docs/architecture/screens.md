# The documentation and add-ons screens

Both are `Browser` (`src/shared/browser.ts`): a full-screen overlay with a searchable list by groups on the left and what the chosen item holds on the right; below 80 columns they take turns. It only draws and reads keys: what an item holds comes from `content(item, width)`, cached by item and width, and Enter goes to `choose` or, without it, to the content.

Extensions ask for them through `pi.events` (`src/shared/screens.ts`), so that the help does not import them.

## Documentation (`handbook/`, Alt+H, `/qode:docs`)

The pages are `docs/en/` and `docs/es/`, the same files GitHub shows: there is no second copy to keep up to date, and `main` already ships them. `pages.ts` takes the list from `docs/README.md` or `docs/README.es.md`: each `## ` is a group and each `- [Title](path): summary.` under it a page, so **a new page appears by adding it to both indexes**. Its id is the English path (`learn/skills`), which a translated page gives in the link of its first line.

`pageText()` removes what a terminal cannot follow: that first line, images, HTML lines, the footer of neighboring pages and the addresses of links within the repository. A section asked for by the help is the n-th `## `, so both languages must keep the same sections (a test checks the pages under `learn/`).

The shortcut only works with the focus on pi's editor, like the others.

## Skills, MCP servers and plugins (`addons/`, Alt+E, `/qode:skills`, `/qode:mcp`, `/qode:plugins`)

Three screens in one place, switched with Tab (`Tabs` of `shared/browser.ts`). Each lists what the user has and, below, what can be got. The screen only lists and chooses: on Enter it closes, `hub.ts` runs what was chosen and opens it again with what there is then. `inventory.ts` reads, `manage.ts` writes, `entries.ts` turns both into rows and Markdown, escaping what comes from files or the internet, and `actions.ts` is what Enter does on the user's own.

- **Ask as little as possible** (the user's rule): a server's name is taken from its address (`freeName()`), and one chosen from the featured list is added with no question. What runs third-party code or is not reviewed is confirmed.
- **What can be got** is a `Shelf` per screen (`store/shelf.ts`): the featured rows, a search and, for plugins, the most downloaded of npm, which arrive after the screen is open (`Browser.replace()`). Nothing is asked of the internet until a screen that needs it is opened or a search is made. Nothing runs without the user: these are commands and keys, not tools, so the model cannot install anything.
- **Plugins** are named by `shared/plugins.ts`, as in STATS: the user's extensions of one folder are one row (`pluginsOf()`), turned off together; a piece of one is never removed, which could break it or delete through a linked folder.
- **A server's tools** (`tools.ts`) go under its description, one line each, and in a searchable screen with their parameters. Which only read is the server's word (`readOnlyHint`).
- **Listing never installs**: `resolve()` is called with `skip` for what is missing, and it does not connect MCP servers; the tool count of each one comes from the tools the session already has.
- **Turning off** writes `-path` (and `+path` to turn on) in the settings, as `pi config` does; only for the user's and the project's own files. Single pieces of a package are left to `qode config`.
- **Removing** a skill or an extension moves it to `qode-removed/` in the agent directory: nothing of the user's is deleted. Only what is inside a `skills` or `extensions` folder.
- **MCP servers** are added and removed with pi's own `mcp add` and `mcp remove`, run without a shell (`run.ts`); pi has no command to turn one off, so `enabled` is written in its file.
- **Connecting** (`servers.ts` has the dialogs, `connect.ts` the logic): after `mcp add`, `mcp list --json` says whether it answers; on `needs-auth`, `mcp login` runs as a subprocess, which opens the browser itself and whose output gives the address to show. Esc kills it (`dialogs.ts` `waitFor`).
- **What else it needs** is asked for (`askAll()`): the parts of an address, headers, arguments and variables the registry declares; with no sign-in, a token; and if it still does not connect, another header or variable. What is given after the first `mcp add` is written into the server's entry (`addServerValues()`), since adding again would replace it.
- **GitHub** offers no client registration, so pi cannot sign in to it: the header is `!echo Bearer $(gh auth token)`, and without a session `gh auth login --web` runs with no terminal, printing the one-time code that the box shows. Without `gh`, a token is pasted.
- **Pasted keys** (`keys.ts`) go to `<agent dir>/qode-keys/<server>`, mode 600, and the header is `!cat` of that file (`<server>.<VAR>` for a local server's variables). `permissions/sensitive.ts` counts that folder and `mcp-auth.json` as secrets. Removing a server signs out and deletes its keys.
- **Featured servers** (`store/catalog.ts`): their addresses and sign-ins were checked by hand; check them again if one stops working. The registry (`store/registry.ts`) takes anyone's entries, so an identifier, version, variable name or address is only taken in its expected shape: they end up in a command.
- **Skills** (`store/skillFiles.ts`): a shallow clone without files, then only the skill's folder is checked out, so nothing of the repository is run. Links, submodules, more than 200 files or 10 MB are refused, and the user looks at every file before it is copied to `skills/`. skills.sh's search is not a documented API.
- **Preview of a skill found** (`store/skillPreview.ts`): stopping on a result (`dwell.ts`, 300 ms) asks skills.sh for its files (`/api/download/…`, not documented either) and shows its `SKILL.md`; it is kept in memory for that search. It is only to read: the review and the installation still use the repository's files, because skills.sh's copy may differ. If it fails, the row says what it said before. Anthropic's skills have none, since nothing is asked for before searching.
- **Packages** are installed with `packageManager()` (`install.ts`), after a warning: they run with full access.
- **Servers need no `/reload`** (`live.ts`): one added or changed while qode is open is registered with `pi.registerMcpServer()`, which connects it at once. pi gives `mcp.json` precedence, but only the one read at `session_start`, so those cannot be taken over: changing or removing one says to reload. What pi refuses, or with `--no-mcp`, too.
- Other changes need `/reload`. qode.cli does not reload by itself: it resets the permissions of the session.

The skills in `addons/skills/` come with qode.cli and are not part of the workflow (`addons/skills/README.md` says where each one is from). They are given to pi on `resources_discover`, unless the user has one with the same name, which pi would report as a clash.

pi internals to check when updating: the patterns of `setEnabled` follow `config-selector.js`, and MCP files follow `extensions/mcp/config.js`.

The addons screen's menus and boxes (`addons/over.ts`) are pi's components in the shared panel (`src/shared/panel/`), as overlays: `ctx.ui.select()` would take the editor's place, in the chat where the agent may be working, and close the screen. `openHub()` hands that context to everything it calls. While one is open, the closed screen stays drawn behind and holds the keyboard, so a stray `Esc` does not reach the chat and stop the agent.
