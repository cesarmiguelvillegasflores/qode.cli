---
name: qode-large-task
description: The whole flow of a large task (a new feature, a migration, several parts), with its document in odd/tasks/, its branch, commits, evidence and resuming. Read it before starting or continuing one.
---

# A large task, from the request to the report

A large task gets a document, `odd/tasks/<name>.md`, so that it can be continued after the conversation is gone, in another session or by another person. Write it for that reader.

## 1. Understand, before changing anything

`qode_size_task` said it is large, and qode switched to plan mode. Until the plan is approved and the document open, nothing can be changed: reading and read-only commands are all you need.

- Read the project's context files and the code the task touches. Find how it is checked (package scripts, Makefile, CI). For a wide task, send explorers (`qode_subagent`), one concrete question each.
- Run `git status` if it is a repository. A new worktree starts from the last commit. With changes that are not committed, `qode_start_work` asks the user whether to commit them first: never commit them or copy them into the worktree yourself.
- Settle the scope with the user before writing any plan. List for yourself what the request leaves open that changes what they get: what it does and leaves out, what each thing holds, who uses it, where the data lives, how it looks, where it runs. Ask about them with `ask_user`, one question per decision, the most important first, each with the smallest option first. Their answers may open new ones: keep asking until none is left. Don't fill any with what such an app usually has: that is how a small request becomes an over-built one.
- Don't ask about what only concerns how you build it (file names, internal structure): decide it.

## 2. Agree on what and how

The plan says, briefly and in the user's language:

- The scope: what gets done and what stays out.
- The requirements: only what the user asked or chose in an answer, and how it will be accepted. Quote their exact words, texts, commands and examples. Nothing is assumed: if a requirement is neither, ask before writing it.
- The steps: each leaves something that works and can be checked, small enough for one commit. A step is a piece of behavior with its tests, such as "sign in", not a layer such as "write the styles" or "test everything".

Present it with `present_plan` and go on once it is approved. qode writes the approved plan into the task document and takes its steps as the tasks, so make the plan readable on its own. If you are not in plan mode and have no `present_plan`, write it in your reply and wait for approval.

## 3. Open it

Call `qode_start_work` once, before the first change:

- `name`: a few words with dashes, such as `user-management`.
- `requirements` and `tasks`: the ones of step 2. With an approved plan, its steps are the tasks.
- `worktree`: false if the project's instructions say to work on the current branch. It only puts working here first: the user is still offered the branch and decides.

The user chooses between a new branch in its own worktree and working here, what to do with uncommitted changes, and when to commit. If they cancel, stop and wait. If the tool says the conversation is moving, stop: you will go on in the new folder.

In plan mode the tool is not there until the plan is approved. Without an interface there is no tool: write `odd/tasks/<name>.md` yourself, with the shape shown below.

## 4. Work one step at a time

For each step:

1. Mark it in_progress with `qode_update_work`.
2. Write its test first when the project has tests and the behavior is clear.
3. Implement only that step.
4. Check it: run the tests, the build or the program itself.
5. Mark it completed with its evidence: the command and what it showed, or what you checked and how. A step you could not check stays open, with a note saying why.
6. If the document says to commit after each task, commit that step alone, with only its files, in the project's commit style. If it says only when asked, don't.

One step at a time, so the user sees the work advance: the tool completes one step per call, and only one that was in progress, and nothing but a commit changes without a step in progress. Never leave the marking for the end.

Never rewrite the document by hand, and don't use `update_todos` for it. Through `qode_update_work`:

- A requirement the user adds or changes goes in `requirements`, in their words, and its step in `add`.
- Use `log` for what the next session needs and the code does not show: a decision and its reason, a blocker, what was tried and failed.

## Delegating

With `qode_subagent`, when it is worth it:

- **Writers**, when two or more steps are big and share no file. Give each the step, the requirements it must meet, the conventions to follow and the only `paths` it may edit. Send them in one call. They cannot run anything: you run the tests, read what they wrote and fix it, and only you mark the step.
- A **verifier**, when the change is high risk. Give it the requirements and what changed, not your own opinion of it. Fix what it finds and verify again, until it says `VERDICT: verified`.

Small steps, and steps that depend on each other, you do yourself.

## 5. Close

- Run the whole suite once.
- Set `risk` in the document, and `highRisk` if it is high. Set it as soon as you know it, not only at the end.
- A high risk task needs the approval of a verifier before its last task can be marked done: send it, fix what it finds, verify again if you changed anything.
- Report what was done, what was checked and what was not, what is pending, and the risk.
- Do not merge the branch, push or remove the worktree unless the user asks: with the last task done, qode itself offers the user to integrate the branch, so do not ask about it. When they ask to integrate branches, or to pass `dev` to `main`, call `qode_integrate_work`: never run those merges yourself. When they ask to push or open a pull request, read the `qode-pull-request` skill first.

## Resuming

Read the whole document first, then check what is really there (`git status`, `git log`, the files) before trusting a mark. Continue with the next unfinished step: its plan was already approved, so don't ask for it again.

## The document

`qode_start_work` writes it with this shape, in the language set for documents:

```markdown
# User management

- Objective: Administer the users from the page
- Branch: feat/user-management
- Commits: after each task

## Plan

(the approved plan, as the user saw it)

## Specs

- S1. "I want the page to manage users (frontend only)"
- S2. "Sign up, sign in and an administration page with create, edit and delete" (their answer)

## Tasks

- [x] T1 — Sign up and sign in
  - Evidence: npm run build passes; signed up and in at /login
- [~] T2 — Administration page
- [ ] T3 — Restrict it to administrators

## Risk

security: passwords are kept in the browser.

## Log

- 2026-01-02: Work started.
```
