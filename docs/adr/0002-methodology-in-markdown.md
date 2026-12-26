# ADR-0002: The methodology, in Markdown in `odd/`

**Status:** Accepted
**Date:** 2026-12-26
**Decided by:** Cesar Miguel Villegas Flores

## Context

qode is going to have a way of working: rules that are always in the prompt,
guides that are read only when needed and, later, definitions of subagents. It is
text, not code, and it should be seen and changed without looking for it among
the extensions. The methodology is what changes often and what a user reads; the enforcement is code.

## Decision

One folder at the root of the package, `odd/`, which reaches `main`:

- `odd/rules.md`: what is always in the prompt. Short.
- `odd/skills/`: guides in Pi's skill format, with the `qode-` prefix.
- `odd/agents/`: the subagents, when they exist.

`odd/tasks/` is where qode's own task documents go while developing it: it is
ignored by git, so it is never published.

The code that hands them to Pi stays in `src/extensions/` (ADR-0001). What the
model reads is in English and is not translated.

`odd/es/` mirrors those files in Spanish, only to be read in qode. The model
always gets the English ones: one version to test. A user changes how qode
works with their own file of rules (`src/shared/guides.ts`), not by editing a
copy, so there are never two versions that disagree and updates lose nothing.

## Options considered

| Option | For | Against |
| --- | --- | --- |
| **A. A folder at the root** (chosen) | The whole method is seen in one place; the fixed prompt stays short | One more folder to publish |
| B. Inside each extension | What is published does not change | The methodology ends up scattered |
| C. Strings in the code | Nothing to read at startup | Changing a rule means changing code |

## Consequences

- `main` must hold this folder: the list in "Publish to main" includes them.
- The code depends on its path relative to `src/`; if it is ever built, that
  path must be kept.
