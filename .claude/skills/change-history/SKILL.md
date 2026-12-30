---
name: change-history
description: Keeps the git history of qode.cli with one commit per notable change, always working on the dev branch. Use it without being asked when you start changing code in a session (to do it in the dev folder), and as soon as you finish and verify a feature, a change the user can see or a complete refactor, even if the user does not say "commit". Use it too when the user says they did not like something and want it done differently ("I didn't like it", "no me gustó", "quítalo", "hazlo de otra forma", "vuelve a como estaba"), when they ask to go back or restore a commit, version or earlier state, and when they ask to publish or move dev to main. Do not use it for loose edits in the middle of a task.
---

# Change history

The user wants a history in which each commit is one notable feature or change.
That way, if they do not like something, its commit is reverted instead of code
being deleted by hand; and if they want to go back to an earlier state, that
state is recorded. Both depend on each commit being a step that means something:
a commit per edit fills the history with noise, and one that mixes two features
cannot be reverted separately.

## Everything on the dev branch

Work happens directly on `dev`, checked out in `~/Projects/qode.cli`: edit,
verify and commit there, and the user tries it there (the `qode` command runs
that folder). Do not create branches or worktrees per feature unless the user
asks. `dev` is also on GitHub (`origin/dev`); do not touch `main` unless asked.
Leave the folder on `dev`: switching it to `main` would take the development files
from under the `qode` that is running.

Before the first edit, look at `git status` in that folder. Uncommitted changes
that are not yours may be the user's or another session's working at the same
time: do not touch them or include them in your commits, and if they are in the
files you are going to change, ask first.

This is how qode itself is developed. The workflow that qode applies to other
projects (a branch and worktree per large task) is a feature of the product and
does not change this.

## Publish to main

Only when the user asks. `main` is what any user installs: it only holds what is
needed to run the app and its user documentation, without tests, development
skills or technical notes. Publish with the list of what goes in, not of what is
left out, so that a new development file does not slip in.

1. Check that `dev` passes the typecheck and the tests, and that the README files
   and `docs/` are up to date in both languages. Each publication is a version:
   bump it with `npm version X.Y.Z --no-git-tag-version` and write its section in
   `CHANGELOG.md` and `CHANGELOG.es.md` (`0.X.0` with new features, `0.X.Y` with
   only fixes), in a commit on `dev`. If only the documentation changes, there is
   no new version or tag.
2. Check `main` out in a temporary folder, so that `dev` stays where it is:

   ```bash
   publish=$(mktemp -d)/main
   git worktree add "$publish" main && cd "$publish"
   ```

   There, these two commands must show nothing. If the second one shows a fix made
   only on `main`, stop: publishing would delete it; take it to `dev` first with
   `git cherry-pick`, without mixing it with other changes (so the command
   recognizes that it is already on `dev`).

   ```bash
   git status --short
   # Only since the last publication: it cannot compare what is older with dev.
   last=$(git log -1 --merges --first-parent --format=%H main)
   git log --oneline --no-merges --right-only --cherry-pick dev...main "^$last"
   ```

3. Publish:

   ```bash
   git merge --no-ff --no-commit -s ours dev
   git rm -rq .
   git checkout dev -- src odd assets package.json package-lock.json LICENSE .gitignore \
       README.md README.es.md CHANGELOG.md CHANGELOG.es.md \
       docs/README.md docs/README.es.md docs/en docs/es
   git commit
   ```

   The subject is `Publish dev to main` and the body sums up what it brings for
   the user. If the user needs a new file outside `src/`, add it to this list, to
   the one in `CLAUDE.md` and to the one in `documentation.test.ts`.
4. Try `main` as a user would: clone it into a temporary folder, `npm install
   --omit=dev` and open it in tmux.
5. Tag that commit of `main`: `git tag -a vX.Y.Z -m "qode.cli X.Y.Z"`.
6. Go back to `~/Projects/qode.cli` and remove the temporary folder with
   `git worktree remove "$publish"`.
7. Push only if asked, in this order: `main`, the tag and `dev`. Pushing `dev`
   runs `.github/workflows/releases.yml`, which creates on GitHub the release of
   each tag that does not have one.

Never merge `main` into `dev`: it would delete the tests, the development skills
and the technical documentation there.

## When to commit

Commit when a notable change is finished and verified:

- a new feature or a change of behavior that the user sees;
- a redesign or adjustment the user asked for and that now works;
- a complete refactor, or a bug fix.

Do not commit intermediate steps, a state with failing tests or half-done changes
just to "save". If the user keeps iterating on the same thing in the same turn
(for example, "move the mascot to the left" right after creating it), wait until
the request is met and make one commit at the end of the turn. Each new request
that leaves the code in a different, working state deserves its own commit.

The user already authorized these commits: there is no need to ask each time.
Do not push unless asked.

## How to commit

1. Verify: `npm run typecheck` and `npm test`. If something fails, fix it or tell
   the user instead of committing.
2. Review `git status` and `git diff`. Include only the files of the change: if
   there are unrelated changes (the user's or another task's), leave them out and
   say so. Never include secrets (`.env`, credentials,
   `.claude/settings.local.json`).
3. Commit on `dev`, never directly on `main`.
4. If there are two uncommitted notable changes and their files separate well,
   make one commit for each.
5. Commit with a heredoc to keep the line breaks, and report the short hash and
   the subject.

### Message format

- **Subject**: in English, imperative ("Add", "Fix"), describes the result for
  the user, no final period, no prefixes like `feat:`, about 72 characters at
  most.
- **Body**, after a blank line, with lines of about 72 characters: what changes
  for the user and why, and the decisions or limits that cannot be deduced from
  the code (for example, "Pi has no fixed area at the top, so it is an overlay").
  No need to list files: the diff says that.
- **At the end**, the `Co-Authored-By` line that the conversation's attribution
  reminder gives (for example
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`).

Commits made before this rule are in Spanish and stay as they are.

Example:

```
Show the mascot next to the pixel art logo on the start screen

The start screen drops the bordered card and draws, centered, the small
mascot to the left of "qode" in pixel art, with the version and the
shortcuts below. If it does not fit, it shows only "qode v…".

The logo is drawn from a pixel map with half blocks, so that each pixel
comes out square.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

## Undo a change the user did not like

When the user says they did not like something and want it done differently:

1. Find the commit or commits of that feature with `git log --oneline` (and
   `git show --stat <hash>` if in doubt).
2. If there are uncommitted changes, do not lose them: if they are part of what
   is going to be reverted, discard them with the user aware of it; otherwise,
   set them aside with `git stash` and recover them afterwards.
3. Revert with `git revert`, which adds a new commit instead of erasing history,
   so it is also safe if it was already pushed:
   - one commit: `git revert --no-edit <hash>`;
   - several of the same feature: `git revert --no-commit <oldest>^..<newest>`
     and a single commit.
   Write the message like any other: subject `Revert "<original subject>"` and,
   in the body, why (what the user said).
4. If there are conflicts, resolve them keeping the later changes that are not
   part of what is reverted, and verify with the typecheck and the tests.
5. Implement the new version and make its own commit.

If the user only wants to adjust something (not redo it), do not revert: change
the code and commit the adjustment.

Old features came into `dev` through a merge commit: revert that commit with
`git revert -m 1 --no-edit <merge-hash>` (`-m 1` keeps the side of `dev`).

## Restore an earlier state

When the user asks to go back to a commit or to "how it was before X":

1. Identify the commit with `git log --oneline` and confirm it with the user if
   there is any ambiguity.
2. By default, go back without erasing history: revert everything after it in a
   single commit.

   ```bash
   git revert --no-commit <hash>..HEAD
   git commit   # subject: Go back to the state of "<subject of that commit>"
   ```

   The code is then as it was in that commit (including files added or deleted
   afterwards) and anything can be recovered later.
3. Only if the user expressly asks to erase history, use `git reset --hard
   <hash>`: confirm first, warn that uncommitted changes are lost and check with
   `git status -sb` that those commits were not pushed. If they were, explain
   that the remote would have to be rewritten and do not do it without their
   explicit permission.
