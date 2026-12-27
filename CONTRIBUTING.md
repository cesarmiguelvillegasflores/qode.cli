<div align="center">

<h1>Contributing to qode.cli</h1>

<a href="CONTRIBUTING.md"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/language-en-active-dark.svg"><img alt="English" src="assets/language-en-active-light.svg"></picture></a>
<a href="CONTRIBUTING.es.md"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/language-es-dark.svg"><img alt="Español" src="assets/language-es-light.svg"></picture></a>

</div>

Issues and suggestions are welcome [on GitHub](https://github.com/cesarmiguelvillegasflores/qode.cli/issues). The project is changing quickly, so please open an issue to talk about larger changes before sending a pull request.

## Branches

- `main` is what users install. It only holds the code, the package files, the license, the README files, the user documentation (`docs/en`, `docs/es`) and the changelogs.
- `dev` is where the work happens, with the tests and the technical documentation. Create your branch from `dev` and send your pull request to `dev`.

## Set up

```bash
git clone --branch dev https://github.com/cesarmiguelvillegasflores/qode.cli.git
cd qode.cli
npm ci
```

## Commands

```bash
npm run typecheck                            # tsc, including the tests
npm test                                     # every test in tests/
node --test tests/permissions/paths.test.ts   # a single test file
node src/cli.ts                              # run qode.cli from the repository
```

Nothing needs building to develop (only the npm package is built, by `npm pack`), and there is no linter. Before sending a change, make sure that the typecheck and the tests pass. GitHub also runs them on Linux, macOS and Windows for each pull request.

## Architecture

- Each feature is a pi extension in its own folder in `src/extensions/`, with its tests in the matching folder of `tests/`.
- Extensions do not import each other: code shared by several of them lives in `src/shared/`.
- [`docs/adr/0001-organize-by-extensions.md`](docs/adr/0001-organize-by-extensions.md) explains why, and [`CLAUDE.md`](CLAUDE.md) gives the common rules and says which file in [`docs/architecture/`](docs/architecture/) describes each extension in detail.

## Conventions

- Node runs the `.ts` files directly, so relative imports include the `.ts` extension, only erasable TypeScript syntax is allowed (no `enum`, no parameter properties) and type-only imports use `import type`.
- The project is developed in English: folders, files, identifiers, comments, tests, technical notes and commit messages.
- User-facing text lives in each extension's `texts.ts`, in English and Spanish.
- When a change is visible to the user, update its page in `docs/en/` and `docs/es/`, and the changelog (`CHANGELOG.md` and `CHANGELOG.es.md`). The README files only hold the essentials.
- Everything is written in English and Spanish, with the same content. A test checks that no page is missing and no link is broken.
