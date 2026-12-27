[Documentación](../../README.es.md) › El proyecto · [English](../../en/project/releases.md)

# Versiones

Las versiones están en [GitHub](https://github.com/cesarmiguelvillegasflores/qode.cli/releases), y todo lo que cambió en cada una, en el [registro de cambios](../../../CHANGELOG.es.md).

## Qué significan los números

qode.cli sigue el [versionado semántico](https://semver.org/lang/es/). Mientras empiece por `0`, está en desarrollo:

- **`0.X.0`**: funciones nuevas. Pueden cambiar comandos, atajos o configuración.
- **`0.X.Y`**: arreglos y ajustes pequeños.

`qode -v` dice cuál tienes. Las versiones anteriores a la 0.5.0 se numeraron después, a partir de cada subida a `main`, así que en ellas `qode -v` muestra otro número.

## Cómo se publica una

1. Se sube la versión en `package.json`, con su apartado en `CHANGELOG.md` y `CHANGELOG.es.md`.
2. Las pruebas pasan en Linux, macOS y Windows.
3. `dev` se publica en `main`, y ese commit recibe la etiqueta `vX.Y.Z`.
4. GitHub crea la versión a partir de la etiqueta, con el texto del registro de cambios, y publica esa versión en el apartado Packages del repositorio.

---

← [Cómo funciona](como-funciona.md)
