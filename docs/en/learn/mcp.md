[Documentation](../../README.md) › Learn · [Español](../../es/aprender/mcp.md)

# MCP servers

MCP (Model Context Protocol) is a standard way to connect the agent to other programs, called **servers**, that give it new tools: read a database, use a browser, look up documentation, manage issues.

A server is a program made to speak MCP, not any command. It runs on your computer (**local**) or on the internet (**remote**, with an address).

## Add one

`/qode:mcp` (or `Alt+E`, then `Tab` to **MCP**) shows your servers and, below, the ones you can add:

- **With your account** (your browser opens at its page to allow it): Expo, Sentry, Linear, Notion, Vercel, Supabase, Stripe, Canva.
- **With a key:** GitHub.
- **No account:** Context7, DeepWiki, Hugging Face.
- **On your computer:** Playwright, Chrome DevTools, Filesystem.

Press `Enter` on one: it is added for all your projects, connected, and if it needs your account the browser opens. Nothing else is asked, and the agent can use it right away.

Under each of yours, on the right, are its tools and what each one does (`→` to scroll). `Enter` › **See its tools** lists them with a search, what each one does and what it is given. Those that only consult are apart from those that can change things, as far as the server says so.

Next to each of yours it says how many tools it gives, or why none yet: «connecting…», «not connected» (press `Enter` and sign in) or «needs /reload», when it was added from outside qode or you changed one that was there when you opened it.

- **«Search the MCP registry»** looks in the [official registry](https://registry.modelcontextprotocol.io) by name. **Anyone can publish there: those results are not reviewed.** The screen only goes to the internet when you search.
- **«Another one: paste its URL (and token)»** is for any other server: paste its URL (or the command that starts it) and say whether it is for all your projects or only this one. If it has a sign-in, your browser opens; if it wants a token instead, qode asks for it right there. If it asks for something else, choose «Give it another header» or «Give it a variable».
- When a server from a list needs something (a token, a header, part of its address), qode asks for each thing when you add it. You can give more later: choose the server › «Give it a token, header or variable».

From a terminal:

```bash
# Local: what follows -- is the command that starts it.
qode mcp add filesystem -- npx -y @modelcontextprotocol/server-filesystem .

# Remote.
qode mcp add docs --url https://example.com/mcp
```

Add `-l` to save it in the project. Then type `/reload`.

## Keys and passwords

Do not write them in the file. Put them in an environment variable and name it:

```bash
qode mcp add tools --env API_KEY='${TOOLS_KEY}' -- uvx tools-mcp
qode mcp add docs --url https://example.com/mcp --bearer-token-env-var DOCS_TOKEN
```

The single quotes matter: the file keeps the name of the variable, not its value.

## Signing in

Many remote servers (Sentry, Linear, Notion, Vercel, Supabase…) let you **sign in with your account in the browser**: when you add one from the screen, your browser opens by itself. Allow access there and come back. Later, choose the server in `/qode:mcp` › «Sign in or check the connection» or «Sign out».

A server that only takes a key asks you to paste it. It is typed hidden and saved in `~/.pi/agent/qode-keys/`, in a file only your user can read, **not encrypted**; `mcp.json` only points to it, and the agent needs your permission to read it. Removing the server deletes the key.

## GitHub

`/qode:mcp` › **GitHub** › `Enter`. If you have a session in [GitHub CLI](https://cli.github.com/) (`gh`), qode uses it and it is done. If `gh` is there without a session, qode shows a code and opens GitHub: type the code there and allow access. Without `gh`, it opens the page of your [access tokens](https://github.com/settings/tokens): create one and paste it.

## Playwright's browser

Playwright uses Google Chrome. If you do not have it, qode.cli gives it your Chromium, unless the server's command already says which browser to use (`--browser`, `--executable-path`…).

The agent uses it hidden. `/qode:browser` shows its window, so you can watch what it does, and hides it again; it is kept for all your projects. If Playwright is already running, apply the change with `/mcp reconnect playwright`. A `--headless` in the server's command always hides it.

## Check it

- `/mcp` shows each server, whether it is connected, its tools and its errors.
- `qode mcp list` does the same from a terminal.
- In `/qode:mcp`, each server says how many tools it gives.

## The file

The servers are in `~/.pi/agent/mcp.json` (yours) and `.pi/mcp.json` (the project's, read only after you trust it with `/trust`):

```json
{
  "mcpServers": {
    "filesystem": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-filesystem", "."] }
  }
}
```

It is the same format as in other programs, such as Claude Desktop or Cursor: you can copy an entry from there.

## Before adding one

- A local server is a program that runs on your computer with your permissions. Add only those you trust.
- What a server returns comes from outside: it can carry instructions meant to mislead the model.
- Each call to its tools goes through your [modes and permissions](../guide/modes-and-permissions.md).
