[Documentation](../../README.md) › Learn · [Español](../../es/aprender/mcp.md)

# MCP servers

MCP (Model Context Protocol) is a standard way to connect the agent to other programs, called **servers**, that give it new tools: read a database, use a browser, look up documentation, manage issues.

A server is a program made to speak MCP, not any command. It runs on your computer (**local**) or on the internet (**remote**, with an address).

## Add one

- **From the screen:** `Alt+E` or `/qode:addons` › «Add an MCP server». It asks for a name, the command or the address, and whether it is for all your projects or only this one.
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

A remote server that asks you to sign in opens your browser: `/mcp` › the server › «Sign in».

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
