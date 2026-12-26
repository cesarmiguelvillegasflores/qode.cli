[Documentación](../../README.es.md) › Aprende · [English](../../en/learn/mcp.md)

# Servidores MCP

MCP (Model Context Protocol) es una forma estándar de conectar el agente con otros programas, llamados **servidores**, que le dan herramientas nuevas: leer una base de datos, usar un navegador, consultar documentación, gestionar incidencias.

Un servidor es un programa hecho para hablar MCP, no cualquier comando. Corre en tu equipo (**local**) o en internet (**remoto**, con una dirección).

## La tienda

`Alt+E` › «Buscar en la tienda de MCP» muestra servidores conocidos listos para añadir, según cómo se entra:

- **Con tu cuenta** (se abre el navegador): Sentry, Linear, Notion, Vercel, Supabase, Stripe, Canva.
- **Con clave:** GitHub.
- **Sin cuenta:** Context7, DeepWiki, Hugging Face.
- **En tu equipo:** Playwright, Chrome DevTools, Filesystem.

«Buscar en el registro de MCP» busca por nombre en el [registro oficial](https://registry.modelcontextprotocol.io). **Cualquiera puede publicar ahí: esos resultados no están revisados.** La tienda solo sale a internet cuando buscas.

## Añadir uno tuyo

- **Desde la pantalla:** `Alt+E` o `/qode:addons` › «Añadir un servidor MCP». Pide la dirección o el comando, después un nombre (propone uno: `Enter` lo acepta) y si es para todos tus proyectos o solo este. Luego conecta y dice qué pasó.
- **Desde una terminal:**

```bash
# Local: lo que va después de -- es el comando que lo arranca.
qode mcp add filesystem -- npx -y @modelcontextprotocol/server-filesystem .

# Remoto.
qode mcp add docs --url https://example.com/mcp
```

Añade `-l` para guardarlo en el proyecto. Después escribe `/reload`.

## Claves y contraseñas

No las escribas en el archivo. Ponlas en una variable de entorno y nómbrala:

```bash
qode mcp add herramientas --env API_KEY='${CLAVE}' -- uvx herramientas-mcp
qode mcp add docs --url https://example.com/mcp --bearer-token-env-var DOCS_TOKEN
```

Las comillas simples importan: el archivo guarda el nombre de la variable, no su valor.

## Iniciar sesión

Muchos servidores remotos (Sentry, Linear, Notion, Vercel, Supabase…) dejan **iniciar sesión con tu cuenta en el navegador**: al añadirlos desde la pantalla, el navegador se abre solo. Permite el acceso ahí y vuelve. Más tarde, elige el servidor en `Alt+E` › «Iniciar sesión o comprobar la conexión» o «Cerrar sesión».

Un servidor que solo admite clave te pide que la pegues. Se escribe oculta y se guarda en `~/.pi/agent/qode-keys/`, en un archivo que solo tu usuario puede leer, **sin cifrar**; `mcp.json` solo apunta a él, y el agente necesita tu permiso para leerlo. Al quitar el servidor se borra la clave.

## GitHub, paso a paso

1. `Alt+E` › «Añadir un servidor MCP».
2. Pega `https://api.githubcopilot.com/mcp/` y pulsa `Enter`. Acepta el nombre `github`.
3. Elige «Usar mi sesión de GitHub (gh)». Si no tienes sesión, qode muestra un código y abre GitHub: escribe ahí el código y permite el acceso. Necesita [GitHub CLI](https://cli.github.com/) (`gh`); sin él, pega un [token de acceso personal](https://github.com/settings/tokens).
4. Cuando diga que está conectado, escribe `/reload`.

## Comprobarlo

- `/mcp` muestra cada servidor, si está conectado, sus herramientas y sus errores.
- `qode mcp list` hace lo mismo desde una terminal.
- En la pantalla de `Alt+E`, cada servidor dice cuántas herramientas da.

## El archivo

Los servidores están en `~/.pi/agent/mcp.json` (los tuyos) y `.pi/mcp.json` (los del proyecto, que solo se leen después de confiar en él con `/trust`):

```json
{
  "mcpServers": {
    "filesystem": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-filesystem", "."] }
  }
}
```

Es el mismo formato que en otros programas, como Claude Desktop o Cursor: puedes copiar una entrada de allí.

## Antes de añadir uno

- Un servidor local es un programa que corre en tu equipo con tus permisos. Añade solo los de confianza.
- Lo que devuelve un servidor viene de fuera: puede traer instrucciones pensadas para engañar al modelo.
- Cada llamada a sus herramientas pasa por tus [modos y permisos](../guia/modos-y-permisos.md).
