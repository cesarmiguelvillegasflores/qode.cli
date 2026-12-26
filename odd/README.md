# ODD: how qode.cli works

This folder is the methodology qode.cli gives the model, taken from the Organic Driven Development. The model reads these files; change them to change how it works.

| File | What it holds | When the model reads it |
|---|---|---|
| [`rules.md`](rules.md) | Sizing each task, verifying and closing with the risk | In every request |
| [`skills/qode-large-task/`](skills/qode-large-task/SKILL.md) | The whole flow of a large task, and its document | On starting or continuing one |
| [`skills/qode-verify/`](skills/qode-verify/SKILL.md) | Test first, checking and risk | On changing code |

Each large task of a project gets its document in that project, `odd/tasks/<name>.md`.
