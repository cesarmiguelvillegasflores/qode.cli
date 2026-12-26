# ADR-0001: Organize qode by Pi extensions

**Status:** Accepted
**Date:** 2026-12-22
**Decided by:** Cesar Miguel Villegas Flores

## Context

qode is not a fork: it opens Pi with `main()` and adds extensions to it. Today it
only has permissions, but a start screen, a theme, a status bar, tasks and
subagents are planned. With everything in `src/`, it would be hard to know which
file belongs to each feature. Besides, the package will be built for npm and a
single person maintains it, so the structure must be simple.

## Decision

One folder per feature in `src/extensions/`, with these rules:

1. `cli.ts` only reads arguments and gathers the extensions.
2. Each extension's `index.ts` is the only thing imported from outside it and the
   only thing that registers events, commands or interface in Pi.
3. The logic goes in separate modules that do not use the interface, so that they
   can be tested without opening Pi.
4. An extension does not import another. What two of them need moves to
   `src/shared/`, which will be created when needed.
5. Tests go in `tests/`, with the same division, outside what will be published.
6. Before writing something, check whether Pi already offers it.

## Options considered

| Option | For | Against |
| --- | --- | --- |
| **A. One folder per extension** (chosen) | Matches Pi's model; each feature is added or removed whole | Some folder will have a single file |
| B. Everything in `src/` | The simplest today | Features get mixed as it grows |
| C. Layers (domain, application, infrastructure) | Isolates from Pi | Each change touches several folders; too much for a program that depends on Pi |
| D. One npm package per extension | They could be installed separately | Several versions and publications to maintain |

## Consequences

- It is easier to add features and test their logic.
- qode stays tied to Pi's extension API, and a change in it may force the
  `index.ts` files to be adapted.
- If someone wants to use an extension without qode, option D will have to be
  revisited.
