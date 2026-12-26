import assert from "node:assert/strict";
import { homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { locate } from "../../src/extensions/permissions/paths.ts";
import { createFolders } from "./folders.ts";

test("reconoce lo que queda dentro del proyecto", (t) => {
    const { root, project } = createFolders(t);
    const paths = [
        "src/a.ts",
        "nueva/carpeta/c.ts",
        "src/../src/a.ts",
        "../qode/src/a.ts",
        "..oculto",
        "interno/a.ts",
        join(project, "src/a.ts"),
        pathToFileURL(join(project, "src/a.ts")).href,
    ];
    for (const path of paths) {
        assert.equal(locate(path, project).kind, "inside", path);
    }
    // El propio proyecto puede haberse abierto por un enlace.
    assert.equal(locate("src/a.ts", join(root, "acceso")).kind, "inside");
});

test("reconoce lo que queda fuera y su destino real", (t) => {
    const { root, project, external } = createFolders(t);
    const cases: [string, string][] = [
        ["../c.ts", join(root, "c.ts")],
        ["src/../../c.ts", join(root, "c.ts")],
        ["../qode-otro/b.ts", join(external, "b.ts")],
        ["enlace.ts", join(external, "b.ts")],
        ["enlace/nueva/c.ts", join(external, "nueva/c.ts")],
        [join(external, "b.ts"), join(external, "b.ts")],
        [pathToFileURL(join(external, "b.ts")).href, join(external, "b.ts")],
    ];
    for (const [path, target] of cases) {
        assert.deepEqual(locate(path, project), { kind: "outside", target }, path);
    }
    assert.equal(locate("~", project).kind, "outside");
    assert.equal(locate("~/qode-no-existe", homedir()).kind, "inside");
});

test("no da por buena una ruta que no puede comprobar", (t) => {
    const { project } = createFolders(t);
    // Windows no distingue una carpeta que falta de un archivo usado como carpeta: no deja escribir ahí.
    const inAFile = process.platform === "win32" ? [] : ["src/a.ts/c.ts"];
    for (const path of ["roto.ts", "roto.ts/c.ts", ...inAFile, "file://%"]) {
        assert.equal(locate(path, project).kind, "uncertain", path);
    }
    assert.equal(locate("c.ts", project, { mustExist: true }).kind, "uncertain");
});
