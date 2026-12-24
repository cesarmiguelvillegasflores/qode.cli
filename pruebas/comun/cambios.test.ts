import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { leerCambios, leerDiffDe, sumar } from "../../src/comun/cambios.ts";
import { crearRepositorio, ejecutar } from "./repositorio.ts";

const largo = Array.from({ length: 20 }, (_, i) => `línea ${i}\n`).join("");

test("cuenta lo modificado, nuevo, borrado, renombrado y binario", async (t) => {
    const { carpeta, git } = crearRepositorio(t);
    const en = (ruta: string) => join(carpeta, ruta);
    writeFileSync(en("a.txt"), "uno\ndos\n");
    writeFileSync(en("viejo.txt"), largo);
    writeFileSync(en("fuera.txt"), "x\n");
    writeFileSync(en(".gitignore"), "ignorado\n");
    git("add", "-A");
    git("commit", "-qm", "inicio");
    writeFileSync(en("a.txt"), "uno\ntres\ncuatro\n");
    git("mv", "viejo.txt", "con espacio y ñ.txt");
    writeFileSync(en("con espacio y ñ.txt"), `${largo}otra\n`);
    rmSync(en("fuera.txt"));
    mkdirSync(en("sub"));
    writeFileSync(en("sub/nuevo.txt"), "a\nb\nsin salto");
    writeFileSync(en("sub/dato.bin"), Buffer.from([1, 0, 2]));
    writeFileSync(en("ignorado"), "x\n");

    // Desde una subcarpeta también sale todo el repositorio.
    const cambios = (await leerCambios(ejecutar, en("sub")))!;
    assert.deepEqual(cambios.archivos, [
        { ruta: "a.txt", tipo: "modificado", mas: 2, menos: 1 },
        { ruta: "con espacio y ñ.txt", antes: "viejo.txt", tipo: "renombrado", mas: 1, menos: 0 },
        { ruta: "fuera.txt", tipo: "borrado", mas: 0, menos: 1 },
        { ruta: "sub/dato.bin", tipo: "nuevo", mas: 0, menos: 0, sinSeguir: true, opaco: true },
        { ruta: "sub/nuevo.txt", tipo: "nuevo", mas: 3, menos: 0, sinSeguir: true },
    ]);
    assert.deepEqual(sumar(cambios.archivos), { mas: 6, menos: 2 });

    const diff = (i: number) => leerDiffDe(ejecutar, cambios, cambios.archivos[i]!);
    assert.deepEqual(await diff(0), ["@@ -1,2 +1,3 @@", " uno", "-dos", "+tres", "+cuatro"]);
    assert.equal((await diff(1))!.at(-1), "+otra");
    assert.equal((await diff(1))!.filter((linea) => /^[+-]/.test(linea)).length, 1);
    assert.deepEqual(await diff(2), ["@@ -1 +0,0 @@", "-x"]);
    assert.equal(await diff(3), undefined);
    assert.deepEqual(await diff(4), ["@@ -0,0 +1,3 @@", "+a", "+b", "+sin salto"]);
});

test("sin commits compara con un repositorio vacío", async (t) => {
    const { carpeta, git } = crearRepositorio(t);
    assert.deepEqual((await leerCambios(ejecutar, carpeta))!.archivos, []);
    writeFileSync(join(carpeta, "a"), "1\n2\n");
    writeFileSync(join(carpeta, "b"), "1\n");
    git("add", "a");
    const cambios = (await leerCambios(ejecutar, carpeta))!;
    assert.deepEqual(cambios.archivos.map(({ ruta, tipo, mas }) => [ruta, tipo, mas]), [
        ["a", "nuevo", 2],
        ["b", "nuevo", 1],
    ]);
    assert.deepEqual(await leerDiffDe(ejecutar, cambios, cambios.archivos[0]!), ["@@ -0,0 +1,2 @@", "+1", "+2"]);
});

test("fuera de un repositorio, o sin git, no hay cambios", async (t) => {
    const carpeta = mkdtempSync(join(tmpdir(), "qode-"));
    t.after(() => rmSync(carpeta, { recursive: true, force: true }));
    assert.equal(await leerCambios(ejecutar, carpeta), undefined);
    const sinGit = async () => Promise.reject(new Error("ENOENT"));
    assert.equal(await leerCambios(sinGit, carpeta), undefined);
});

test("no ejecuta los programas que configure el repositorio ni se cuelga con tuberías", async (t) => {
    const { carpeta, git } = crearRepositorio(t);
    const en = (ruta: string) => join(carpeta, ruta);
    writeFileSync(en("a.txt"), "uno\n");
    writeFileSync(en(".gitattributes"), "*.txt diff=malo\n");
    git("add", "-A");
    git("commit", "-qm", "inicio");
    const testigo = en(".git/ejecutado");
    git("config", "diff.external", `touch ${testigo}; true`);
    git("config", "diff.malo.textconv", `touch ${testigo}; cat`);
    git("config", "core.fsmonitor", `touch ${testigo}; true`);
    writeFileSync(en("a.txt"), "dos\n");
    execFileSync("mkfifo", [en("tuberia")]);
    const cambios = (await leerCambios(ejecutar, carpeta))!;
    assert.deepEqual(await leerDiffDe(ejecutar, cambios, cambios.archivos[0]!), ["@@ -1 +1 @@", "-uno", "+dos"]);
    assert.equal(existsSync(testigo), false);
});
