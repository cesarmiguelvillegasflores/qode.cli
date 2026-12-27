<div align="center">

<h1>Contribuir a qode.cli</h1>

<a href="CONTRIBUTING.md"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/language-en-dark.svg"><img alt="English" src="assets/language-en-light.svg"></picture></a>
<a href="CONTRIBUTING.es.md"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/language-es-active-dark.svg"><img alt="Español" src="assets/language-es-active-light.svg"></picture></a>

</div>

Los avisos de errores y las sugerencias son bienvenidos [en GitHub](https://github.com/cesarmiguelvillegasflores/qode.cli/issues). El proyecto cambia rápido, así que abre un aviso para hablar de los cambios grandes antes de enviar un pull request.

## Ramas

- `main` es lo que instalan los usuarios. Solo contiene el código, los archivos del paquete, la licencia, los README, la documentación de uso (`docs/en`, `docs/es`) y los registros de cambios.
- `dev` es donde se trabaja, con las pruebas y la documentación técnica. Crea tu rama desde `dev` y envía tu pull request a `dev`.

## Preparación

```bash
git clone --branch dev https://github.com/cesarmiguelvillegasflores/qode.cli.git
cd qode.cli
npm ci
```

## Comandos

```bash
npm run typecheck                            # tsc, incluidas las pruebas
npm test                                     # todas las pruebas de tests/
node --test tests/permissions/paths.test.ts   # un solo archivo de pruebas
node src/cli.ts                              # ejecutar qode.cli desde el repositorio
```

Para desarrollar no hay que compilar nada (solo se compila el paquete de npm, con `npm pack`) y no hay linter. Antes de enviar un cambio, comprueba que pasan la revisión de tipos y las pruebas. GitHub también las ejecuta en Linux, macOS y Windows en cada pull request.

## Arquitectura

- Cada función es una extensión de pi en su propia carpeta de `src/extensions/`, con sus pruebas en la carpeta equivalente de `tests/`.
- Las extensiones no se importan entre sí: el código que comparten varias está en `src/shared/`.
- [`docs/adr/0001-organize-by-extensions.md`](docs/adr/0001-organize-by-extensions.md) (en inglés) explica por qué, y [`CLAUDE.md`](CLAUDE.md) (en inglés) da las reglas comunes y dice qué archivo de [`docs/architecture/`](docs/architecture/) describe cada extensión en detalle.

## Convenciones

- Node ejecuta directamente los archivos `.ts`, así que las importaciones relativas llevan la extensión `.ts`, solo se admite sintaxis de TypeScript que se pueda borrar (sin `enum` ni propiedades en los parámetros) y las importaciones de tipos usan `import type`.
- El proyecto se desarrolla en inglés: carpetas, archivos, identificadores, comentarios, pruebas, notas técnicas y mensajes de commit.
- Los textos visibles están en el `texts.ts` de cada extensión, en inglés y español.
- Cuando un cambio sea visible para el usuario, actualiza su página en `docs/es/` y `docs/en/`, y el registro de cambios (`CHANGELOG.es.md` y `CHANGELOG.md`). Los README solo llevan lo esencial.
- Todo se escribe en inglés y español, con el mismo contenido. Una prueba comprueba que no falte ninguna página ni haya enlaces rotos.
