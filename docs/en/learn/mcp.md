[Documentation](../../README.md) › Learn · [Español](../../es/aprender/mcp.md)

# MCP servers

MCP (Model Context Protocol) is a standard way to connect the agent to other programs, called **servers**, that give it new tools: read a database, use a browser, look up documentation, manage issues.

A server is a program made to speak MCP, not any command. It runs on your computer (**local**) or on the internet (**remote**, with an address).

## The store

`Alt+E` › «Search the MCP store» lists well-known servers ready to add, by how you get in:

- **With your account** (your browser opens): Sentry, Linear, Notion, Vercel, Supabase, Stripe, Canva.
- **With a key:** GitHub.
- **No account:** Context7, DeepWiki, Hugging Face.
- **On your computer:** Playwright, Chrome DevTools, Filesystem.

«Search the MCP registry» looks in the [official registry](https://registry.modelcontextprotocol.io) by name. **Anyone can publish there: those results are not reviewed.** The store only goes to the internet when you search.

## Add one of your own

- **From the screen:** `Alt+E` or `/qode:addons` › «Add an MCP server». It asks for the address or the command, then a name (one is proposed: `Enter` accepts it), and whether it is for all your projects or only this one. Then it connects and says what happened.
- **From a terminal:**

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

Many remote servers (Sentry, Linear, Notion, Vercel, Supabase…) let you **sign in with your account in the browser**: when you add one from the screen, your browser opens by itself. Allow access there and come back. Later, choose the server in `Alt+E` › «Sign in or check the connection» or «Sign out».

A server that only takes a key asks you to paste it. It is typed hidden and saved in `~/.pi/agent/qode-keys/`, in a file only your user can read, **not encrypted**; `mcp.json` only points to it, and the agent needs your permission to read it. Removing the server deletes the key.

## GitHub, step by step

1. `Alt+E` › «Add an MCP server».
2. Paste `https://api.githubcopilot.com/mcp/` and press `Enter`. Accept the name `github`.
3. Choose «Use my GitHub session (gh)». If you have no session, qode shows a code and opens GitHub: type the code there and allow access. It needs [GitHub CLI](https://cli.github.com/) (`gh`); without it, paste a [personal access token](https://github.com/settings/tokens).
4. When it says it is connected, type `/reload`.

## Check it

- `/mcp` shows each server, whether it is connected, its tools and its errors.
- `qode mcp list` does the same from a terminal.
- In the screen of `Alt+E`, each server says how many tools it gives.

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
