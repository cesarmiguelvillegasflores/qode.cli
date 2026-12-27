[Documentación](../../README.es.md) › Primeros pasos · [English](../../en/getting-started/configuration.md)

# Configuración y datos

qode.cli usa la carpeta del agente de pi, `~/.pi/agent`, o la que indique `PI_CODING_AGENT_DIR`. Si ya usas pi, qode.cli comparte sus credenciales, modelos, ajustes, extensiones y sesiones.

## Los archivos de qode.cli

| Archivo | Qué guarda |
|---|---|
| `qode.json` | El idioma (`/language`), el editor (`/editor`), tus [perfiles de modelos](../guia/flujo-de-trabajo.md#un-modelo-para-cada-rol) y si ya viste la bienvenida |
| `qode-usage.json` | El último uso conocido de tus planes, para que la barra superior lo muestre en cuanto se abre qode.cli |
| `qode-permissions.json` | Los permisos que guardaste, por proyecto, y las reglas para prohibir |
| `mcp.json` | Tus [servidores MCP](../aprender/mcp.md) |
| `qode-keys/` | Las claves de los servidores que solo admiten clave, sin cifrar, que solo tu usuario puede leer |
| `qode-rules.md` | Tus [reglas propias](../guia/flujo-de-trabajo.md), que se envían con cada petición |
| `qode-sounds/` | Los archivos de sonido, que escribe qode.cli |

Las sesiones también se guardan ahí, salvo que lo abras con `--no-session`.

## Reglas de permisos

`/permissions` muestra y quita los permisos guardados. Para prohibir algo, edita `qode-permissions.json` (si tienes un `qode-permisos.json` de una versión anterior, sigue siendo el que se usa: edita ese). Admite `allow` (permitir) y `deny` (prohibir), cada uno con `bash` (comandos) y `tools` (herramientas), arriba para todos los proyectos o dentro de `projects` para uno:

```json
{
  "deny": { "bash": ["git push *"] },
  "projects": {
    "/home/ana/mi-proyecto": {
      "allow": { "bash": ["npm test"] }
    }
  }
}
```

Este archivo nunca se lee del propio proyecto: uno que clones no puede traer sus permisos. Si el archivo está dañado, no se autoriza nada de lo que diga.

## Contexto del proyecto

Igual que pi, qode.cli carga archivos como `AGENTS.md` o `CLAUDE.md` del proyecto en el que lo abres. Úsalos para contarle al agente cómo funciona tu proyecto.

## Qué herramientas tiene el agente

qode.cli activa `grep`, `find` y `ls` de pi, así que el agente puede buscar sin un comando, y sin preguntarte, cada vez. Elígelas tú con el ajuste `defaultTools` de pi (`["-grep"]` quita una, una lista de nombres las reemplaza todas) o con `--tools` y `--exclude-tools`.

También añade `qode_web_search` y `qode_web_fetch`, para [buscar en la web y leer páginas](../guia/modos-y-permisos.md#la-web). `--exclude-tools qode_web_search,qode_web_fetch` las quita.

---

← [Primer uso](primer-uso.md) · [La interfaz](../guia/interfaz.md) →
