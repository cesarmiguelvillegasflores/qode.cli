# The documentation and add-ons screens

Both are `Browser` (`src/shared/browser.ts`): a full-screen overlay with a searchable list by groups on the left and what the chosen item holds on the right; below 80 columns they take turns. It only draws and reads keys: what an item holds comes from `content(item, width)`, cached by item and width, and Enter goes to `choose` or, without it, to the content.

Extensions ask for them through `pi.events` (`src/shared/screens.ts`), so that the help does not import them.

## Documentation (`handbook/`, Alt+H, `/qode:docs`)

The pages are `docs/en/` and `docs/es/`, the same files GitHub shows: there is no second copy to keep up to date, and `main` already ships them. `pages.ts` takes the list from `docs/README.md` or `docs/README.es.md`: each `## ` is a group and each `- [Title](path): summary.` under it a page, so **a new page appears by adding it to both indexes**. Its id is the English path (`learn/skills`), which a translated page gives in the link of its first line.

`pageText()` removes what a terminal cannot follow: that first line, images, HTML lines, the footer of neighboring pages and the addresses of links within the repository. A section asked for by the help is the n-th `## `, so both languages must keep the same sections (a test checks the pages under `learn/`).

The shortcut only works with the focus on pi's editor, like the others.

## Skills, MCP servers and extensions (`addons/`, Alt+E, `/qode:addons`)

The screen only lists and chooses; on Enter it closes, the actions are asked with pi's dialogs and it opens again with what there is then (`index.ts`). `inventory.ts` reads, `manage.ts` writes and `entries.ts` turns it into rows and Markdown, escaping what comes from files.

- **Nothing runs without the user.** The screen is a command and a key, not a tool: the model cannot install anything through it. Installing a package and adding a server ask for confirmation, since both run third-party code.
- **Listing never installs**: `resolve()` is called with `skip` for what is missing, and it does not connect MCP servers; the tool count of each one comes from the tools the session already has.
- **Turning off** writes `-path` (and `+path` to turn on) in the settings, as `pi config` does; only for the user's and the project's own files. Single pieces of a package are left to `qode config`.
- **Removing** a skill or an extension moves it to `qode-removed/` in the agent directory: nothing of the user's is deleted. Only what is inside a `skills` or `extensions` folder.
- **MCP servers** are added and removed with pi's own `mcp add` and `mcp remove`, run without a shell; pi has no command to turn one off, so `enabled` is written in its file.
- **Connecting** (`servers.ts` has the dialogs, `connect.ts` the logic): the address or command is asked first and a name is proposed, since asking the name first had people pasting the address there. After `mcp add`, `mcp list --json` says whether it answers; on `needs-auth`, `mcp login` runs as a subprocess, which opens the browser itself and whose output gives the address to show. Esc kills it (`dialogs.ts` `waitFor`).
- **GitHub** offers no client registration, so pi cannot sign in to it: the header is `!echo Bearer $(gh auth token)`, and without a session `gh auth login --web` runs with no terminal, printing the one-time code that the box shows.
- **Pasted keys** (`keys.ts`) go to `<agent dir>/qode-keys/<server>`, mode 600, and the header is `!cat` of that file. `permissions/sensitive.ts` counts that folder and `mcp-auth.json` as secrets. Removing a server signs out and deletes its key.
- **The store** (`store/`): `catalog.ts` holds the featured servers (their addresses and sign-ins were checked by hand; check them again if one stops working) and `registry.ts` reads the official registry, only when the user searches. Anyone publishes there, so an identifier, version, variable name or address is only taken in its expected shape: they end up in a command. The store's screens use `screen.ts`, like the add-ons one, and adding goes through the same `addServer()`.
- Changes need `/reload`. qode.cli does not reload by itself: it resets the permissions of the session.

The skills in `addons/skills/` come with qode.cli and are not part of the workflow (`addons/skills/README.md` says where each one is from). They are given to pi on `resources_discover`, unless the user has one with the same name, which pi would report as a clash.

pi internals to check when updating: the patterns of `setEnabled` follow `config-selector.js`, and MCP files follow `extensions/mcp/config.js`.
