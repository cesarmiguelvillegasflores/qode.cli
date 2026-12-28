[Documentation](../../README.md) › Guide · [Español](../../es/guia/flujo-de-trabajo.md)

# Workflow

qode.cli gives the model a way of working, so that the effort matches the task. It applies to every request, without you asking for it.

The method is **ODD (Organic Driven Development)**. *Organic* means the process grows with the task: small work stays light, and large work is tracked in a document you can resume. You can also learn it from null, in `/help`, «The qode workflow».

## What it does

1. Changes files only when you asked for a change.
2. Reads the code before deciding, reusing what exists and following the project's conventions.
3. Asks you about each decision that changes what you get, instead of assuming it. It builds only what you asked or chose.
4. Sizes the task.
5. Writes the test first, when the project has tests and the expected behavior is clear, and reproduces a bug before fixing it.
6. Checks the result before saying it is done.
7. Ends by saying apart what it did, what it checked and what is pending, with the risk of the change.

Risk does not depend on size: one line in a sign-in can be high risk. Problems it notices beyond what you asked are mentioned, not fixed.

## Small and large tasks

Before changing anything, the model has to size your request, and you see the result in the chat, with why it decided so next to it, such as «Small task · only changes how one section looks» or «Large task · new feature · adds a cart the shop does not have». `Ctrl+O` expands it with a longer explanation and how each question was answered. There are two sizes, and no medium one.

| | When | What happens |
|---|---|---|
| Small | One bounded change with a clear outcome: a fix, a text, a style, one element or one function | It is just done, with no plan or commit unless you ask |
| Large | A new feature (user management, a cart, a search…), a migration or redesign, several parts that could be checked on their own, or requirements that could be lost | It switches to [plan mode](modes-and-permissions.md#plan-mode), shows you the plan and, once you approve it, opens a task document before changing files |

In doubt it treats the task as large: you can still work without a branch, or cancel. The number of files or lines does not decide it.

This is not left to the model's memory: until the request is sized, qode.cli refuses its edits and the commands that change something, and for a large task it goes on refusing them until the task document is open. Reading is always possible. The model still answers the questions that size the task, but it cannot lower a large one by asking again: if you think it got it wrong, tell it. It is not a protection against damage: for that there are the [modes and permissions](modes-and-permissions.md).

What the model is told is in the [`odd/`](../../../odd/README.md) folder of qode.cli.

## Your project's git

The first time you open qode.cli in a folder without git, it asks whether to create it, with two branches: `main`, the main one, and `dev`, where the work is done. It makes a first commit with your files and leaves you on `dev`.

- Secrets (`.env`, keys) and dependencies (`node_modules/` and the like) stay out. Without a `.gitignore`, qode.cli writes one.
- If git has no name or email, it asks for them and keeps them in that project only, so each one can have its own.
- After «Not now» it does not ask again in that folder; the [changes view](changes.md) still offers it. It is never offered in your home folder or above, nor in a folder that holds other repositories.

When a large task starts on `main` or `master`, it recommends moving to `dev`, creating it if needed. You can stay where you are: it is asked once per project.

## Large tasks

qode.cli goes to plan mode by itself, also if you were in manual mode. The plan says what gets done and what stays out, the requirements and the steps. If something is not right, write it under the plan; when you approve it, you choose whether to carry it out in auto or manual mode. It does not go to plan mode while the conversation has another large task unfinished.

Then, before changing anything, it asks you two things:

1. **Where to work.** A new branch, `feat/<name>`, in its own folder inside the project (`.qode/worktrees/<name>`), or right here. With the branch, the conversation moves to that folder by itself. Your folder stays on the branch it was on, and git does not see the new one.
2. **When to commit.** After each task, or only when you ask.

The new folder starts from the last commit. If you have files that are not committed, qode.cli lists them and asks: **commit them first**, so that the new branch has them, or **create the worktree without them**, and they stay where they are. If your project's instructions say to work on one branch, working here comes first, but the new branch is still offered. Without git, without commits or with a conversation that is not saved, it can only work here, and says why. In a new folder the [permissions you saved](modes-and-permissions.md) for the project are asked again, because it is another folder.

The agent does one step at a time: it cannot complete several at once or one it had not started, so the tasks panel advances as the work does.

## When the task is done

With the last step of a task in its own branch, qode.cli asks what to do:

- **Improve something:** you write what, and it goes on in the same branch.
- **Integrate into `dev`** (or, without it, into the branch it started from).
- **Integrate into another branch**, chosen from a list.
- **Leave it as it is:** you can integrate it later from `/qode:work`.

After integrating into a branch that is open in a folder, such as `dev`, the conversation moves there and the agent checks that everything still works together: it runs the project's tests or build, or reviews what the task changed. If all passes, qode.cli offers to delete the worktree. If something fails, you choose to have it fixed there or to undo the integration, which leaves the branch as it was. Several tasks are integrated and checked one at a time.

You can also ask for it in the chat, for one task or several ("integrate the worktrees into dev"): qode.cli does it, asking you as above, and the agent never merges by itself.

Integrating makes one merge commit, so the whole task can be reverted at once. It asks before committing what is left and takes back a merge with conflicts, offering that the agent solve them in the task's branch. It does nothing over uncommitted changes in the destination, or over files there that are not in git and the branch brings too: it says which ones, also to the agent. If they are identical to the branch's, it offers to replace them. It never pushes. Afterwards you can delete the worktree and the branch: the conversation moves back and the task document is kept.

If the worktree still has [files to review](changes.md#to-review-and-reviewed), it says how many before deleting it, and offers to review them first: on closing the changes, the question comes back. They stay in the list of the branch you integrated into.

To work on several tasks at once, open another qode.cli in another terminal: each large task goes in its own worktree. Before committing in a folder where another one is open, qode.cli says so, and it does not delete a worktree with one inside.

## Passing to production

`dev` is where the work is tried; `main` keeps what can go to production. Nothing reaches `main` until you say so: choose **Pass dev to main** in `/qode:work`, or ask for it in the chat. qode.cli shows the commits that would go and, once you confirm, merges them without moving your folder, which stays on `dev`. It never pushes, and what is not committed does not go.

If `main` has something that `dev` does not, such as an urgent fix made there, qode.cli first brings it into `dev`, so you can try it before passing again. Integrating a task straight into `main` warns that it skips `dev`.

## The task document

Each large task has a file in your project, `odd/tasks/<name>.md`, that you can read and edit:

| Section | What it holds |
|---|---|
| Plan | The plan you approved, with what is in and out |
| Specs | What you asked for, in your words |
| Tasks | The steps of the plan, with their status; each one done has the proof that it works |
| Risk | What the change could break |
| Log | Decisions and blockers, for whoever continues |

It is part of your project: commit it with the code, so that the work can be continued anywhere.

## Subagents

qode.cli can send parts of the work to **subagents**, assistants of its own that do not see the conversation:

| Subagent | What it does | When |
|---|---|---|
| Explorer | Only reads and reports | Understanding something takes a lot of reading |
| Writer | Edits only the files and folders it is given; runs nothing | A large task with big parts that share no file |
| Verifier | Runs the project's checks and looks for faults; edits nothing | After a high risk change |
| Four reviewers | Only read, each looking for one thing: risk, reliability, resilience and readability | Only when you ask, with `/qode:review` |

Small changes qode.cli does itself. Several can work at once. You see each one in the chat: what it is doing, how long it has been and what it has spent, which is also counted in the top bar. Ctrl+O shows their reports, and Esc stops them.

Each one has its own null, in the color of its kind: it comes out of the one beside the chat and takes its place in the **SUBAGENTS** panel on the right, with its name and what it is doing.

`Alt+W`, `/qode:agents` or a click on that panel opens the **subagents screen**. On the left are your agent and its subagents; on the right, what the chosen one is doing: its task, the tools it uses, what they return, the changes it makes and its report. Each one also says which model it uses and how much it thinks, which you set with `/qode:profiles`. `a` shows all the sessions of the project, each with its agents below it, and `o` opens another one. `↑↓` choose, `PgUp` and `PgDn` scroll, `f` follows the latest and `Esc` closes it; the mouse works too.

`/qode:review` reviews the uncommitted changes, or what you name after it (`/qode:review the last commit`): the four reviewers read them at once and qode.cli gives you one list with what they found. It changes nothing until you ask.

A large task of **high risk** is not closed until a verifier has approved it since its last change: finding problems, or not being able to check, is not approval. It counts as high risk when qode.cli says so in the document or when it edited permissions, passwords, tokens or sessions, stored data or what gets installed and published. qode.cli asks you, and you can close it without that approval.

They have the permissions of your session and its [mode](modes-and-permissions.md), and if one needs permission the question says which one asks. No permission lets an explorer change anything, a verifier edit a file, or a writer leave its paths. The writer and the verifier load your extensions, so what these forbid applies to them too. What a writer edits shows in the changes, like any other edit.

## Models for each role

All of them use the model of your agent until you say otherwise. `/qode:profiles` shows the model in use by the main agent, the explorer, the writer, the verifier and the reviewers. Choose a role to change its **model**, how much it **thinks** and its **backup model**, used when the first one cannot be used or fails: a subagent does its task again with it (unless it had already edited something), and the main agent switches to it and asks you to send your message again.

The **Auto mode check** is the model that reviews actions in [auto mode](modes-and-permissions.md#auto-mode). Left as **Automatic**, it is the cheapest recent model of your provider.

**Quality**, **Balanced** and **Saving** fill every role with the latest models of the provider you are using. Price is the only measure of capability qode.cli has for them, so look at what they chose and change what you like.

A change holds for this conversation. **Save as my default** makes new conversations start with it, and **Pin to this project** uses it in this project and its worktrees. Both are kept in your `qode.json`, never in the project. A model you choose with `/model`, or when starting qode.cli (`--model`), is respected.

## Pull requests

qode.cli pushes and opens pull requests only when you ask. Up to about 400 written lines it opens one; above that it asks you whether to split them into chained pull requests, one per part of the work, each on the one before (recommended), or to open a single one. The repository's own rules come first. Opening them on GitHub needs [`gh`](https://cli.github.com) signed in; without it you get the text to paste.

## Continuing another day

`/qode:work` lists the documents of the project and of all its worktrees. Choose one to continue it, which takes you to its folder, or to open it. `/qode:work <name>` continues it directly.

If a task is unfinished when you open qode.cli, null tells you and offers to continue it.

## Settings

`/qode:workflow` turns it off or on, and chooses the language of the task documents: yours, or English, which spends fewer tokens. Both choices are remembered. `/qode:workflow on`, `off`, `docs en` and `docs auto` do it directly.

## Your own rules

To change how qode.cli works, write your rules in `~/.pi/agent/qode-rules.md`, in any language: «Ask me before adding a dependency», «Write comments in Spanish». They are sent with every request, as you wrote them, and win over qode.cli's workflow. They count from your next message, and also for the subagents. Text between `<!--` and `-->` is not sent.

- They are for all your projects. What is particular to one goes in its `AGENTS.md`, which wins over them.
- They change how the model works, not what qode.cli enforces: permissions, sizing each task and the document of a large one stay as they are.

qode.cli's own guides are in [`odd/`](../../../odd/README.md), in English, which is what the model reads, with a Spanish translation in `odd/es/`. Don't edit them: updating qode.cli replaces them.

## What to expect

These are instructions to the model, not something qode.cli enforces: a model can skip one. [Permissions](modes-and-permissions.md) do apply always.

What your project says in `AGENTS.md` comes first. So if your project works on a single branch or runs its tests its own way, write it there.

The details of how to check a change are in the `qode-verify` skill, which comes with qode.cli. The model reads it when it needs it, and you can call it with `/skill:qode-verify`.

---

← [Modes and permissions](modes-and-permissions.md) · [Review changes](changes.md) →
