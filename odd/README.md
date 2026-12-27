# ODD: how qode.cli works

This folder is the methodology qode.cli gives the model: Organic Driven Development. The model reads these files; change them to change how it works.

| File | What it holds | When the model reads it |
|---|---|---|
| [`rules.md`](rules.md) | Sizing each task, verifying and closing with the risk | In every request |
| [`skills/qode-large-task/`](skills/qode-large-task/SKILL.md) | The whole flow of a large task, and its document | On starting or continuing one |
| [`skills/qode-verify/`](skills/qode-verify/SKILL.md) | Test first, checking and risk | On changing code |
| [`skills/qode-review/`](skills/qode-review/SKILL.md) | A review by four subagents | When a review is asked for |
| [`agents/explorer.md`](agents/explorer.md) | The subagent that only reads and reports | By that subagent |
| [`agents/writer.md`](agents/writer.md) | The one that edits only the paths it is given | By that subagent |
| [`agents/verifier.md`](agents/verifier.md) | The one that checks a change and edits nothing | By that subagent |
| [`agents/review-*.md`](agents/) | The four reviewers: risk, reliability, resilience and readability | By each of them |

Two things do not depend on the model remembering them: nothing is changed until the request is sized (`qode_size_task` decides small or large from the model's answers), and a large task changes nothing until its document is open (`src/extensions/workflow/gate.ts`). A large task also starts in plan mode, and the plan the user approves is written into its document.

`es/` holds the same files in Spanish for people to read; the model never reads them. A translation names the version of the file it was made from in its first line, and a test fails until it follows a change.

Users do not edit these files: their own rules go in `~/.pi/agent/qode-rules.md`, sent after `rules.md` and winning over it (`src/shared/guides.ts`).

Each large task of a project gets its document in that project, `odd/tasks/<name>.md`.
