---
name: qode-verify
description: How to verify a code change before reporting it as done, test first, and judge its risk. Use when implementing or fixing something, and before saying it works.
---

# Verify a change

## Before writing code

- Find how this project is checked: its context files, package scripts, Makefile or CI configuration. Use those commands; don't invent new ones.
- For a bug someone reported, reproduce it first with their own steps or command. Reading the code is not reproducing it.

## Test first

When there are tests you can run and the expected behavior is clear:

1. Write the smallest test of the behavior and run it: it must fail for the reason you expect.
2. Implement the minimum that makes it pass, and run it.
3. Add the other cases that matter, such as errors and limits.
4. Clean up, and run it again.

When test first doesn't apply (documentation, no test runner, nothing observable to assert), say why in one line and check it another way. A test file existing is not proof that it ran.

## While working and at the end

- Run the focused test while iterating and the whole suite once at the end. If the suite takes more than a few minutes, run what covers your change and say what you left out.
- For something visible (a page, a terminal interface), use it as the user would.
- Read your own `git diff`: nothing unrelated, no leftovers, no secrets.

## Report

- What you ran and what happened, with the real output of anything that failed.
- What you could not check, and why.
- Never describe a check you did not run.

## Risk

A change is high risk when a mistake would be hard to notice, hard to undo, or reaches beyond the change:

1. Data: migrations, rewriting or deleting stored data, format changes.
2. Security: authentication, permissions, credentials, secrets, sandboxing.
3. Contracts others already use: public API, command line flags, config formats.
4. Concurrency.
5. Delivery or environment: installers, releases, CI, deployment, dependencies.
6. No test would catch it if it broke.

For a high risk change, check the specific way it could go wrong, not only the happy path.
