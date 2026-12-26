[Documentation](../../README.md) › Guide · [Español](../../es/guia/modos-y-permisos.md)

# Modes and permissions

`Shift+Tab` or `/mode` chooses how much freedom the agent has. Every session starts in manual.

| | Plan | Manual | Auto |
|---|---|---|---|
| Read and search | yes | yes | yes |
| Edit files of the project | no | asks | yes |
| Read-only commands (`git status`) | yes | yes | yes |
| Other commands (`npm test`) | no | asks | asks |
| Edit files outside the project | no | always asks | always asks |
| Dangerous commands (`rm -rf`) | no | always asks | always asks |
| Files with keys (`.env`, private keys) | read: always asks | always asks | always asks |
| MCP servers and other extensions | always asks | asks | asks |

"Always asks" means it can only be allowed once, and no saved permission skips it.

## When it asks

It shows exactly what it is going to do, and you allow it once, for this session, always in this project (commands and other tools), or block it.

- **A permission covers that command, not all of bash**: allowing `npm test` does not allow `npm publish`. For known subcommands (`git commit`, `npm run build`, `cargo test`…) the prefix is remembered; otherwise, the exact command.
- **Editing files and running commands are separate permissions**: allowing edits never allows commands.
- **A command [in the background](processes-and-tasks.md#commands-the-agent-does-not-wait-for) asks like any other**, and a permission or a rule for a command covers both.
- **Changes to `.git` and `.pi` always ask**, also in auto mode, because they can run code.
- **Saved permissions** are listed and removed with `/permissions`. You can also [write rules that forbid](../getting-started/configuration.md#permission-rules).

> [!IMPORTANT]
> Recognizing dangerous commands and files with keys is a guide, not a sandbox: a command or script you approve can read or write anything your user can.

## Plan mode

The agent investigates without changing anything and shows you a plan. Approve it to carry on in manual or auto mode, or keep planning. Its steps become the [tasks](processes-and-tasks.md#tasks).

## When it has a doubt

If only you can settle something, the agent asks you with options to choose from, or you write your own answer.

## Without an interface

With `-p`, JSON mode, or piped input or output, everything that needs permission is blocked, so those modes are read-only. The exceptions are the saved permissions and what `--allow` lists:

```bash
qode -p --allow "edit,npm test" "fix the tests"
```

`edit` means editing inside the project; `npm test *` accepts more arguments.

---

← [Sessions](sessions.md) · [Review changes](changes.md) →
