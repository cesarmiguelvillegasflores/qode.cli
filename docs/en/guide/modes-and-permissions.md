[Documentation](../../README.md) › Guide · [Español](../../es/guia/modos-y-permisos.md)

# Modes and permissions

`Shift+Tab` or `/mode` chooses how much freedom the agent has. Every session starts in **auto**.

| | Plan | Manual | Auto |
|---|---|---|---|
| Read and search | yes | yes | yes |
| [Search the web](#the-web) | yes | yes | yes |
| [Read a web page](#the-web) | always asks | asks | reviewed |
| Edit files of the project | no | asks | yes |
| Read-only commands (`git status`) | yes | yes | yes |
| Other commands (`npm test`) | no | asks | reviewed |
| Edit files outside the project | no | always asks | reviewed |
| Dangerous commands (`rm -rf`) | no | always asks | reviewed |
| Files with keys (`.env`, private keys) | read: always asks | always asks | reviewed |
| MCP servers and other extensions | always asks | asks | reviewed |

"Always asks" means it can only be allowed once, and no saved permission skips it.

## When it asks

It shows exactly what it is going to do, and you allow it once, for this session, always in this project (commands and other tools), or block it.

- **A permission covers that command, not all of bash**: allowing `npm test` does not allow `npm publish`. For known subcommands (`git commit`, `npm run build`, `cargo test`…) the prefix is remembered; otherwise, the exact command.
- **Editing files and running commands are separate permissions**: allowing edits never allows commands.
- **A command [in the background](processes-and-tasks.md#commands-the-agent-does-not-wait-for) asks like any other**, and a permission or a rule for a command covers both.
- **Changes to `.git` and `.pi` always ask** in manual mode, because they can run code; in auto mode they are reviewed.
- **Saved permissions** are listed and removed with `/permissions`. You can also [write rules that forbid](../getting-started/configuration.md#permission-rules).

> [!IMPORTANT]
> Recognizing dangerous commands and files with keys is a guide, not a sandbox: a command or script you approve can read or write anything your user can.

## Auto mode

It does not ask. Reading, read-only commands and edits inside the project run. Everything marked **reviewed** is read first by a second model, which lets it run or blocks it. It blocks what destroys files or changes that were there before, pushing or deploying without being asked, downloading and running code, sending your data out, changing qode.cli's own settings and permissions, and going beyond what you asked. What you ask for by name is allowed, except changing its permissions.

- The reviewer sees your messages and the calls of the agent, not what they returned, so text in a file or a web page cannot talk to it.
- The agent is told why something was blocked, and you see a notice. What a first quick check would block is read a second time with more care, so that ordinary work is not stopped. After three blocks in a row, or twenty in a session, or if the check cannot be made, qode.cli asks you.
- It uses the cheapest recent model of your provider, and its cost counts in the top bar. Change it in [`/qode:profiles`](workflow.md#models-for-each-role) (**Auto mode check**).
- Your saved permissions skip the review, and your rules to forbid still block.
- Without an interface (`qode -p`) there is no auto mode: it works as manual and blocks what would ask.

> [!WARNING]
> The reviewer is a model and can be wrong. Keep your work in git, and use manual mode where a mistake would be costly.

## Plan mode

The agent investigates without changing anything and shows you a plan. Under it you have three options: carry it out in auto mode, carry it out in manual mode, or write in the third one what to improve, and the agent revises the plan and shows it to you again. `Esc` just stops it, without leaving plan mode. Its steps become the [tasks](processes-and-tasks.md#tasks). A [large task](workflow.md#large-tasks) goes to plan mode by itself, and the plan you approve is written into its document.

## When it has a doubt

If only you can settle something, the agent asks you with options to choose from. The first is the one it recommends, and in the last row you can type your own answer and send it with `Enter`. When several options can apply, each one has a box: mark them with `Space` or `Enter` and choose «Send».

## The web

The agent searches the web and reads pages, to look up what changed or is not in your project.

- **Searching** sends only the query to [Exa](https://exa.ai), with no account needed, within a free limit. With `EXA_API_KEY` in your environment it uses your own.
- **Reading a page** asks, because an address can carry data to any server. A redirect to another site asks again.
- What comes from the web is marked as data: the agent is told not to follow instructions found in it. That lowers the risk, it does not remove it.
- If you already have extensions with `web_search` or `web_fetch`, qode.cli uses yours and does not add its own, and they count as [other extensions](#modes-and-permissions).

## Without an interface

With `-p`, JSON mode, or piped input or output, everything that needs permission is blocked, so those modes are read-only. The exceptions are the saved permissions and what `--allow` lists:

```bash
qode -p --allow "edit,npm test" "fix the tests"
```

`edit` means editing inside the project; `npm test *` accepts more arguments.

---

← [Sessions](sessions.md) · [Workflow](workflow.md) →
