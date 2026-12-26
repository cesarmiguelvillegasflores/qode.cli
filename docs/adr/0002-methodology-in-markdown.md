# ADR-0002: The methodology, in Markdown at the root

**Status:** Accepted
**Date:** 2026-12-26
**Decided by:** Cesar Miguel Villegas Flores

## Context

qode is going to have a way of working: rules that are always in the prompt,
guides that are read only when needed and, later, definitions of subagents. It is
text, not code, and it should be seen and changed without looking for it among
the extensions. It is the usual separation.

## Decision

Folders at the root of the package, which reach `main`:

- `rules/`: what is always in the prompt. Short.
- `skills/`: guides in Pi's skill format, with the `qode-` prefix.
- `agents/`: the subagents, when they exist.

The code that hands them to Pi stays in `src/extensions/` (ADR-0001). What the
model reads is in English and is not translated.

## Options considered

| Option | For | Against |
| --- | --- | --- |
| **A. Folders at the root** (chosen) | Visible at a glance; the fixed prompt stays short | Three more folders to publish |
| B. Inside each extension | What is published does not change | The methodology ends up scattered |
| C. Strings in the code | Nothing to read at startup | Changing a rule means changing code |

## Consequences

- `main` must hold these folders: the list in "Publish to main" includes them.
- The code depends on their path relative to `src/`; if it is ever built, that
  path must be kept.
