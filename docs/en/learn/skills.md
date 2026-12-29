[Documentation](../../README.md) › Learn · [Español](../../es/aprender/skills.md)

# Skills

A skill is a folder of instructions for one kind of work: how your team writes commit messages, how to fill a report, how to deploy your project. The model sees only its name and description until a task calls for it, so having many costs little context.

## Use one

The model loads a skill by itself when your request matches its description. To force it, type `/skill:name` followed by your request.

## See yours

`/qode:skills` (or `Alt+E`) shows your skills and, below, the ones you can install. Choose one of yours to read it, turn it off or remove it.

## Install one

Skills come as a folder, a git repository or an npm package. Read what you install: a skill can tell the model to run programs.

- **From the screen:** `/qode:skills` lists Anthropic's skills (PDF, Word, spreadsheets, presentations, design…) and «Search skills.sh» looks for more: stop on a result and its `SKILL.md` shows on the right, without downloading the skill (`→` to read it). Press `Enter`: only that skill's folder is downloaded, with `git` and without running anything, and you look at its instructions, files and license before installing it. **Those of a search are not reviewed.**
- **Several at once:** «Install from npm, git or a folder», with a source such as `git:github.com/author/skills`.
- **From a terminal:** `qode install git:github.com/anthropics/skills`.
- **By hand:** copy the folder of the skill to `~/.pi/agent/skills/` (all your projects) or `.agents/skills/` (one project).

Then type `/reload`.

Places to find them: [skills.sh](https://skills.sh), the [skills of Anthropic](https://github.com/anthropics/skills) and the [gallery of pi packages](https://pi.dev/packages).

## Create one

qode.cli comes with **skill-creator**, Anthropic's skill for creating skills. Ask for it in your own words, «create a skill to write my release notes», or choose «Create a skill» in `/qode:skills`. It asks what it needs and writes the files.

## The parts of a skill

```text
release-notes/              the folder, named like the skill
├── SKILL.md                the only file that is required
├── scripts/                programs it can run (optional)
├── references/             documents to read only when needed (optional)
└── assets/                 templates, images… used in the result (optional)
```

`SKILL.md` has two parts. First a header between `---` lines:

```markdown
---
name: release-notes
description: Write the release notes from the commits. Use when the user asks for release notes, a changelog or what changed in a version.
---
```

| Field | What to write |
|---|---|
| `name` | Lowercase letters, numbers and hyphens, up to 64 characters. It is also the `/skill:name` |
| `description` | Up to 1024 characters: **what it does and when to use it**. It is all the model sees to decide, so name the words you would use |
| `license`, `compatibility`, `metadata` | Optional |
| `disable-model-invocation` | `true` to use it only with `/skill:name` |

Then the instructions, in plain Markdown:

```markdown
# Release notes

1. List the commits since the last tag.
2. Group them: new, fixed, changed.
3. Write them for who uses the program, not for who wrote it.

Read `references/style.md` before writing.
```

## Advice

- Give the steps and why they matter; a model follows a reason better than an order.
- Keep `SKILL.md` short (under 500 lines) and move the long parts to `references/`.
- Refer to its files with paths relative to the folder.
- A skill in a project loads only after you trust the project (`/trust`).
