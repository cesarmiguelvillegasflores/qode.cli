import assert from "node:assert/strict";
import { homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { ubicar } from "../../src/extensions/permissions/paths.ts";
import { crearCarpetas } from "./folders.ts";

test("reconoce lo que queda dentro del proyecto", (t) => {
    const { raiz, proyecto } = crearCarpetas(t);
    const rutas = [
        "src/a.ts",
        "nueva/carpeta/c.ts",
        "src/../src/a.ts",
        "../qode/src/a.ts",
        "..oculto",
        "interno/a.ts",
        join(proyecto, "src/a.ts"),
        pathToFileURL(join(proyecto, "src/a.ts")).href,
    ];
    for (const ruta of rutas) {
        assert.equal(ubicar(ruta, proyecto).tipo, "dentro", ruta);
    }
    // El propio proyecto puede haberse abierto por un enlace.
    assert.equal(ubicar("src/a.ts", join(raiz, "acceso")).tipo, "dentro");
});

test("reconoce lo que queda fuera y su destino real", (t) => {
    const { raiz, proyecto, externa } = crearCarpetas(t);
    const casos: [string, string][] = [
        ["../c.ts", join(raiz, "c.ts")],
        ["src/../../c.ts", join(raiz, "c.ts")],
        ["../qode-otro/b.ts", join(externa, "b.ts")],
        ["enlace.ts", join(externa, "b.ts")],
        ["enlace/nueva/c.ts", join(externa, "nueva/c.ts")],
        [join(externa, "b.ts"), join(externa, "b.ts")],
        [pathToFileURL(join(externa, "b.ts")).href, join(externa, "b.ts")],
    ];
    for (const [ruta, destino] of casos) {
        assert.deepEqual(ubicar(ruta, proyecto), { tipo: "fuera", destino }, ruta);
    }
    assert.equal(ubicar("~", proyecto).tipo, "fuera");
    assert.equal(ubicar("~/qode-no-existe", homedir()).tipo, "dentro");
});

test("no da por buena una ruta que no puede comprobar", (t) => {
    const { proyecto } = crearCarpetas(t);
    // Windows no distingue una carpeta que falta de un archivo usado como carpeta: no deja escribir ahí.
    const enUnArchivo = process.platform === "win32" ? [] : ["src/a.ts/c.ts"];
    for (const ruta of ["roto.ts", "roto.ts/c.ts", ...enUnArchivo, "file://%"]) {
        assert.equal(ubicar(ruta, proyecto).tipo, "incierta", ruta);
    }
    assert.equal(ubicar("c.ts", proyecto, { debeExistir: true }).tipo, "incierta");
});
