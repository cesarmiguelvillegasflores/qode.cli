<div align="center">

<h1>Contributing to qode.cli</h1>

<a href="CONTRIBUTING.md"><picture><source media="(prefers-color-scheme: dark)" srcset="imagenes/idioma-en-activo-oscuro.svg"><img alt="English" src="imagenes/idioma-en-activo-claro.svg"></picture></a>
<a href="CONTRIBUTING.es.md"><picture><source media="(prefers-color-scheme: dark)" srcset="imagenes/idioma-es-oscuro.svg"><img alt="Español" src="imagenes/idioma-es-claro.svg"></picture></a>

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
npm test                                     # every test in pruebas/
node --test pruebas/permisos/rutas.test.ts   # a single test file
node src/cli.ts                              # run qode.cli from the repository
```

There is no build step or linter. Before sending a change, make sure that the typecheck and the tests pass. GitHub also runs them on Linux, macOS and Windows for each pull request.

## Architecture

- Each feature is a pi extension in its own folder in `src/extensiones/`, with its tests in the matching folder of `pruebas/`.
- Extensions do not import each other: code shared by several of them lives in `src/comun/`.
- [`docs/adr/0001-organizar-por-extensiones.md`](docs/adr/0001-organizar-por-extensiones.md) (in Spanish) explains why, and [`CLAUDE.md`](CLAUDE.md) gives the common rules and says which file in [`docs/arquitectura/`](docs/arquitectura/) describes each extension in detail.

## Conventions

- Node runs the `.ts` files directly, so relative imports include the `.ts` extension, only erasable TypeScript syntax is allowed (no `enum`, no parameter properties) and type-only imports use `import type`.
- Identifiers and commit messages are in Spanish.
- User-facing text lives in each extension's `textos.ts`, in English and Spanish.
- When a change is visible to the user, update its page in `docs/en/` and `docs/es/`, and the changelog (`CHANGELOG.md` and `CHANGELOG.es.md`). The README files only hold the essentials.
- Everything is written in English and Spanish, with the same content. A test checks that no page is missing and no link is broken.
