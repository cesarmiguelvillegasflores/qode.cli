[Documentation](../../README.md) › Getting started · [Español](../../es/primeros-pasos/configuracion.md)

# Configuration and data

qode.cli uses pi's agent directory, `~/.pi/agent`, or the one in `PI_CODING_AGENT_DIR`. If you already use pi, qode.cli shares its credentials, models, settings, extensions and sessions.

## qode.cli's files

| File | What it holds |
|---|---|
| `qode.json` | The language (`/language`), the editor (`/editor`), your [model profiles](../guide/workflow.md#models-for-each-role) and whether you have seen the welcome |
| `qode-usage.json` | The last known usage of your plans, so the top bar shows it as soon as qode.cli opens |
| `qode-permissions.json` | The permissions you saved, per project, and the rules that forbid |
| `mcp.json` | Your [MCP servers](../learn/mcp.md) |
| `qode-keys/` | The keys of the servers that only take a key, unencrypted, readable only by your user |
| `qode-rules.md` | Your [own rules](../guide/workflow.md), sent with every request |
| `qode-sounds/` | The sound files, written by qode.cli |

Sessions are saved there too, unless you start with `--no-session`.

## Permission rules

`/permissions` lists and removes the saved permissions. To forbid something, edit `qode-permissions.json` (if you have a `qode-permisos.json` from an earlier version, it is still the one in use, so edit that one). It takes `allow` and `deny`, each with `bash` (commands) and `tools`, at the top for every project or inside `projects` for one:

```json
{
  "deny": { "bash": ["git push *"] },
  "projects": {
    "/home/ana/my-project": {
      "allow": { "bash": ["npm test"] }
    }
  }
}
```

This file is never read from the project itself: a project you clone cannot bring its own permissions. If the file is damaged, nothing in it is authorized.

## Project context

Like pi, qode.cli loads files such as `AGENTS.md` or `CLAUDE.md` from the project you open it in. Use them to tell the agent how your project works.

## Which tools the agent has

qode.cli turns on pi's `grep`, `find` and `ls`, so the agent can search without a command, and without asking you, each time. Choose them yourself with pi's `defaultTools` setting (`["-grep"]` removes one, a list of names replaces them all) or with `--tools` and `--exclude-tools`.

It also adds `qode_web_search` and `qode_web_fetch`, to [search the web and read pages](../guide/modes-and-permissions.md#the-web). `--exclude-tools qode_web_search,qode_web_fetch` removes them.

---

← [First steps](first-steps.md) · [The interface](../guide/interface.md) →
