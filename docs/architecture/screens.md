# The documentation and add-ons screens

Both are `Browser` (`src/shared/browser.ts`): a full-screen overlay with a searchable list by groups on the left and what the chosen item holds on the right; below 80 columns they take turns. It only draws and reads keys: what an item holds comes from `content(item, width)`, cached by item and width, and Enter goes to `choose` or, without it, to the content.

Extensions ask for them through `pi.events` (`src/shared/screens.ts`), so that the help does not import them.

## Documentation (`handbook/`, Alt+H, `/qode:docs`)

The pages are `docs/en/` and `docs/es/`, the same files GitHub shows: there is no second copy to keep up to date, and `main` already ships them. `pages.ts` takes the list from `docs/README.md` or `docs/README.es.md`: each `## ` is a group and each `- [Title](path): summary.` under it a page, so **a new page appears by adding it to both indexes**. Its id is the English path (`learn/skills`), which a translated page gives in the link of its first line.

`pageText()` removes what a terminal cannot follow: that first line, images, HTML lines, the footer of neighboring pages and the addresses of links within the repository. A section asked for by the help is the n-th `## `, so both languages must keep the same sections (a test checks the pages under `learn/`).

The shortcut only works with the focus on pi's editor, like the others.
