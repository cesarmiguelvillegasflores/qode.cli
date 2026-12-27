[Documentation](../../README.md) › The project · [Español](../../es/proyecto/versiones.md)

# Releases

The versions are on [GitHub](https://github.com/cesarmiguelvillegasflores/qode.cli/releases), and everything that changed in each one, in the [changelog](../../../CHANGELOG.md).

## What the numbers mean

qode.cli follows [semantic versioning](https://semver.org/). While it starts with `0`, it is in development:

- **`0.X.0`**: new features. Commands, shortcuts or configuration may change.
- **`0.X.Y`**: fixes and small adjustments.

`qode -v` says which one you have. The versions before 0.5.0 were numbered afterwards, from each upload to `main`, so there `qode -v` shows a different number.

## How one is published

1. The version goes up in `package.json`, with its section in `CHANGELOG.md` and `CHANGELOG.es.md`.
2. The tests pass on Linux, macOS and Windows.
3. `dev` is published in `main`, and that commit gets the tag `vX.Y.Z`.
4. GitHub creates the release from the tag, with the text of the changelog, and publishes that version in the repository's Packages section.

---

← [How it works](how-it-works.md)
