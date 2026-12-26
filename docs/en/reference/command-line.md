[Documentation](../../README.md) › Reference · [Español](../../es/referencia/linea-de-comandos.md)

# Command line

```bash
qode                                           # open in this folder
qode "explain the structure of this project"   # with a message already sent
qode -p "what does src/cli.ts do?"             # print the answer and exit
qode -c                                        # continue the last session
qode --session <id>                            # open a specific session
qode -v                                        # qode.cli's version
qode --help                                    # every option (pi's)
```

pi's options and subcommands work the same. The most common:

| Option | What it does |
|---|---|
| `--model <name>` | Model to use |
| `--thinking <level>` | Thinking level |
| `--no-session` | Do not save the session |
| `--tools`, `--exclude-tools` | Which tools the agent has |
| `--no-mcp` | Do not connect MCP servers |
| `--allow <list>` | qode.cli's own: what is allowed without asking |

## In scripts

`-p` is read-only, unless you allow something with `--allow`: see [Without an interface](../guide/modes-and-permissions.md#without-an-interface).

```bash
qode -p --allow "edit,npm test" "fix the tests"
git diff | qode -p "review this change"
```

---

← [Commands](commands.md) · [How it works](../project/how-it-works.md) →
