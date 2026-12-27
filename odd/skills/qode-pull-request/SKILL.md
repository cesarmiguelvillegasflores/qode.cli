---
name: qode-pull-request
description: Read it before pushing a branch or opening a pull request. It says when to offer splitting a large change into chained pull requests and how to write them.
---

# Publish a change

Only what the user asked for: a request to commit is not one to push, and one to push is not one to open a pull request.

## 1. Measure it

Find the branch it will go to (the repository's default one, unless the user or the repository says another: check, do not assume `main`) and count what was written since it: `git diff --stat <base>...HEAD`. Leave out what nobody writes by hand: lock files, generated code, snapshots and binaries. If there are uncommitted changes, say that they are not part of it.

## 2. One or several

- Up to about 400 written lines: one pull request.
- More: a person reviews it badly. Tell the user how many lines it is and ask with `ask_user`: split it into chained pull requests (first, recommended), saying the parts you see and what each holds, or open a single one. Do as they answer.

If the repository has its own rules on size or on how to open pull requests (`CONTRIBUTING.md`, a template), they win.

## 3. Splitting

- By what each part does, never by kind of file: a part builds and passes its tests on its own, with the tests and documents of what it adds.
- Usually the commits already mark the parts. Make one branch per part, the first from the base and each next one from the one before, and point each pull request to the branch before it.
- Do not rewrite the user's branch or force push: make new branches.
- Never shrink a part by removing tests, comments or documents, or by squeezing the code. If a part cannot be split and stay whole, say so and leave it large.

## 4. Write each one

What it does and why, how it was checked (the real commands and their result), and, when chained, which one it depends on and which comes next, and the order to merge them. Use the repository's template if there is one.

Without the tool to open it (such as `gh`, or without signing in), push if that was asked, and give the user the text and the address to open it.
