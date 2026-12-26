[Documentación](../../README.es.md) › Aprende · [English](../../en/learn/mcp.md)

# Servidores MCP

MCP (Model Context Protocol) es una forma estándar de conectar el agente con otros programas, llamados **servidores**, que le dan herramientas nuevas: leer una base de datos, usar un navegador, consultar documentación, gestionar incidencias.

Un servidor es un programa hecho para hablar MCP, no cualquier comando. Corre en tu equipo (**local**) o en internet (**remoto**, con una dirección).

## Añadir uno

- **Desde la pantalla:** `Alt+E` o `/qode:addons` › «Añadir un servidor MCP». Pide un nombre, el comando o la dirección, y si es para todos tus proyectos o solo este.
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

Un servidor remoto que pide iniciar sesión abre tu navegador: `/mcp` › el servidor › «Sign in».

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
