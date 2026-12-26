# The web

**Web** (`src/extensions/web/`) gives the model `qode_web_search` and `qode_web_fetch`. `search.ts`, `page.ts` and `markdown.ts` do the work without the interface; `tools.ts` defines the tools and draws them.

- **The user's tools win.** pi reports two tools of the same name as a conflict, and two ways to search would only confuse the model. Each of qode's is registered at `session_start`, when every extension has loaded, and only if there is no `web_search` or `web_fetch`. Their `qode_` names keep another extension's tool from getting their permissions (`permissions.md`).
- **Search** calls `web_search_exa` of Exa's hosted MCP server, which answers without an account within a rate limit, and takes the key in `x-api-key`. It asks for an `objective` besides the query: the same text goes in both. It is one request, not an MCP connection, so it does not appear in `/mcp`. If it stops answering without a key, change `search.ts`.
- **Reading** follows redirects only within the site and never from https to http: the permission was for the address asked, and the model has to ask for the new one. Only text is read, 5 MB at most, and long pages come in parts of 30,000 characters.
- **Markdown** is made in one pass. A tag the page never ends drops the rest, and no expression may go back over a long run of text: a hostile page must not hang qode.cli.
- Whatever comes back is preceded by a line saying it is data from outside. The auto mode reviewer never reads results, so a page cannot talk to it.
- Subagents do not have these tools: their sessions load only what `definitions.ts` lists, without qode's extensions.
