[Documentation](../../README.md) › Learn · [Español](../../es/aprender/odd.md)

# What is ODD

ODD (Organic Driven Development) is the way of working qode.cli gives the model. It is not a command you run: it applies to every request you make.

ODD comes from [Gentle-AI](https://github.com/Gentleman-Programming/gentle-ai), by [Gentleman Programming](https://github.com/Gentleman-Programming). This page explains how qode.cli applies it.

## The idea

*Organic* means that the process grows with the task. Fixing a text should not need a plan and a document; adding user accounts should not be done in one go from a guess.

A model left on its own tends to two mistakes: it starts writing before understanding, and it fills what you did not say with what "such an app usually has". ODD is there against both.

## The pieces

| Piece | What it means |
|---|---|
| Ask | Each decision that changes what you get is a question to you, never an assumption |
| Size | Before changing anything, the request is small or large |
| Document | A large task is written down in `odd/tasks/`, with what you asked, the steps and the proof of each one |
| Isolate | A large task can go on its own branch and folder, so your other work stays as it was |
| Delegate | Subagents read, write or check parts of the work |
| Verify | Nothing is "done" without running what proves it |
| Say the risk | Every change ends with what is pending and what could break |

Two more, only when you ask:

- **RDD** (review driven development): `/qode:review` sends four reviewers, each looking for one thing.
- **Pull requests**: a large change can be split into several chained ones, easier to review.

## Your part

1. Say what you want, in your own words. Say too what you do not want.
2. Answer the questions. A short answer is enough, and there is always a row to write your own.
3. Read the plan before approving it: you can ask for changes.
4. In a large task, choose where to work and when to commit.
5. Read the last line: the risk.

## See it in detail

- [Workflow](../guide/workflow.md): what happens step by step, the task document and the subagents.
- In qode.cli, `Ctrl+H` › «The qode workflow» › «The guides the AI follows»: the exact instructions the model reads.
- «My rules», in that same list: write there how you want it to work.
