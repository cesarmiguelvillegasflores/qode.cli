[Documentación](../../README.es.md) › Aprende · [English](../../en/learn/mcp.md)

# Servidores MCP

MCP (Model Context Protocol) es una forma estándar de conectar el agente con otros programas, llamados **servidores**, que le dan herramientas nuevas: leer una base de datos, usar un navegador, consultar documentación, gestionar incidencias.

Un servidor es un programa hecho para hablar MCP, no cualquier comando. Corre en tu equipo (**local**) o en internet (**remoto**, con una dirección).

## Añadir uno

`/qode:mcp` (o `Alt+E` y `Tab` hasta **MCP**) muestra tus servidores y, debajo, los que puedes añadir:

- **Con tu cuenta** (se abre el navegador en su página para que des permiso): Expo, Sentry, Linear, Notion, Vercel, Supabase, Stripe, Canva.
- **Con clave:** GitHub.
- **Sin cuenta:** Context7, DeepWiki, Hugging Face.
- **En tu equipo:** Playwright, Chrome DevTools, Filesystem.

Pulsa `Enter` sobre uno: se añade a todos tus proyectos, se conecta y, si necesita tu cuenta, se abre el navegador. No pregunta nada más, y el agente puede usarlo al momento.

Debajo de cada uno de los tuyos, a la derecha, están sus herramientas y qué hace cada una (`→` para desplazarte). `Enter` › **Ver sus herramientas** las lista con buscador, qué hace cada una y qué datos pide. Las que solo consultan van aparte de las que pueden cambiar cosas, según lo que diga el servidor.

Junto a cada uno de los tuyos dice cuántas herramientas da, o por qué ninguna todavía: «conectando…», «sin conexión» (pulsa `Enter` e inicia sesión) o «falta /reload», cuando se añadió desde fuera de qode o cambiaste uno que ya estaba al abrirlo.

- **«Buscar en el registro de MCP»** busca por nombre en el [registro oficial](https://registry.modelcontextprotocol.io). **Cualquiera puede publicar ahí: esos resultados no están revisados.** La pantalla solo sale a internet cuando buscas.
- **«Otro: pega su URL (y token)»** sirve para cualquier otro servidor: pega su URL (o el comando que lo arranca) y di si es para todos tus proyectos o solo este. Si tiene inicio de sesión, se abre el navegador; si lo que quiere es un token, qode te lo pide ahí mismo. Si pide otra cosa, elige «Darle otra cabecera» o «Darle una variable».
- Cuando un servidor de una lista necesita algo (un token, una cabecera, una parte de su dirección), qode te pide cada cosa al añadirlo. Puedes darle más después: elige el servidor › «Darle un token, cabecera o variable».

Desde una terminal:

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

Muchos servidores remotos (Sentry, Linear, Notion, Vercel, Supabase…) dejan **iniciar sesión con tu cuenta en el navegador**: al añadirlos desde la pantalla, el navegador se abre solo. Permite el acceso ahí y vuelve. Más tarde, elige el servidor en `/qode:mcp` › «Iniciar sesión o comprobar la conexión» o «Cerrar sesión».

Un servidor que solo admite clave te pide que la pegues. Se escribe oculta y se guarda en `~/.pi/agent/qode-keys/`, en un archivo que solo tu usuario puede leer, **sin cifrar**; `mcp.json` solo apunta a él, y el agente necesita tu permiso para leerlo. Al quitar el servidor se borra la clave.

## GitHub

`/qode:mcp` › **GitHub** › `Enter`. Si tienes sesión en [GitHub CLI](https://cli.github.com/) (`gh`), qode la usa y ya está. Si tienes `gh` sin sesión, qode muestra un código y abre GitHub: escribe ahí el código y permite el acceso. Sin `gh`, abre la página de tus [tokens de acceso](https://github.com/settings/tokens): crea uno y pégalo.

## El navegador de Playwright

Playwright usa Google Chrome. Si no lo tienes, qode.cli le da tu Chromium, salvo que el comando del servidor ya diga qué navegador usar (`--browser`, `--executable-path`…).

El agente lo usa oculto. `/qode:browser` muestra su ventana, para que veas lo que hace, y la vuelve a ocultar; vale para todos tus proyectos. Si Playwright ya está en marcha, aplica el cambio con `/mcp reconnect playwright`. Un `--headless` en el comando del servidor lo oculta siempre.

## Comprobarlo

- `/mcp` muestra cada servidor, si está conectado, sus herramientas y sus errores.
- `qode mcp list` hace lo mismo desde una terminal.
- En `/qode:mcp`, cada servidor dice cuántas herramientas da.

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
