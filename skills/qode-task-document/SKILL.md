---
name: qode-task-document
description: How to open and keep the task document of a large task (odd/tasks/<name>.md), with its branch, commits and resuming. Use when starting or continuing large work.
---

# The task document of a large task

`odd/tasks/<name>.md` is what lets the work continue after the conversation is gone, in another session or by another person. Write it for that reader.

## Before opening it

Agree with the user on what they want and on the steps. Then call `qode_start_work` once:

- `name`: a few words with dashes, such as `csv-export`.
- `requirements`: what was asked and how it will be accepted. Quote the user's exact words, texts, commands and examples; never reword them. Say which items are your assumptions.
- `tasks`: steps that each leave something that works and can be checked, small enough for one commit. Testing belongs to the step it tests, not to a final step.
- `worktree`: false if the project's instructions say to work on the current branch.

The user chooses between a new branch in its own worktree and working here, and when to commit.

## While working

Use `qode_update_work`; do not rewrite the file by hand.

- Mark a task in_progress before starting it, one at a time.
- Mark it completed only with evidence: the command you ran and what it showed, or what you checked and how. A task you could not check stays open, with a note saying why.
- A requirement the user adds or changes goes in `requirements`, in their words, and its task in `add`.
- Use `log` for what the next session needs and the code does not show: a decision and its reason, a blocker, what was tried and failed.
- Set `risk` before finishing.

## Commits

If the document says after each task, commit each completed task by itself, with only its files, following the project's commit style. If it says only when asked, do not commit.

## Resuming

Read the whole document first, then check what is really there (`git status`, `git log`, the files) before trusting a mark. Continue with the next unfinished task.

## Finishing

Report what is pending and the risk. Do not merge the branch, push or remove the worktree unless the user asks.
