[Documentation](../../README.md) › Guide · [Español](../../es/guia/flujo-de-trabajo.md)

# Workflow

qode.cli gives the model a way of working, so that the effort matches the task. It applies to every request, without you asking for it.

## What it does

1. Changes files only when you asked for a change.
2. Reads the code before deciding.
3. Asks you only what only you can decide.
4. Sizes the task.
5. Writes the test first, when the project has tests and the expected behavior is clear.
6. Checks the result before saying it is done.
7. Ends with what is left pending and the risk of the change.

## Small and large tasks

The question is whether someone could finish the work with only your request and `git diff`.

| | When | What happens |
|---|---|---|
| Small | They could | It is just done, with no plan or commit unless you ask |
| Large | They could not: several sessions, waiting on something external, or requirements that could be lost | It says so, agrees on the steps with you before changing files and ticks them off in [TASKS](processes-and-tasks.md#tasks) |

The number of files or lines does not decide it.

## Turning it off

`/qode:workflow` turns it off or on, and the choice is remembered.

## What to expect

These are instructions to the model, not something qode.cli enforces: a model can skip one. [Permissions](modes-and-permissions.md) do apply always.

What your project says in `AGENTS.md` or `CLAUDE.md` comes first. So if your project works on a single branch or runs its tests its own way, write it there.

The details of how to check a change are in the `qode-verify` skill, which comes with qode.cli. The model reads it when it needs it, and you can call it with `/skill:qode-verify`.

---

← [Modes and permissions](modes-and-permissions.md) · [Review changes](changes.md) →
