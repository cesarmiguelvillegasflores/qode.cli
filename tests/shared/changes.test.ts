import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readChanges, readDiffOf, addUp } from "../../src/shared/changes.ts";
import { createRepository, execute } from "./repository.ts";

const long = Array.from({ length: 20 }, (_, i) => `línea ${i}\n`).join("");

test("cuenta lo modificado, nuevo, borrado, renombrado y binario", async (t) => {
    const { folder, git } = createRepository(t);
    const en = (path: string) => join(folder, path);
    writeFileSync(en("a.txt"), "uno\ndos\n");
    writeFileSync(en("viejo.txt"), long);
    writeFileSync(en("fuera.txt"), "x\n");
    writeFileSync(en(".gitignore"), "ignorado\n");
    git("add", "-A");
    git("commit", "-qm", "start");
    writeFileSync(en("a.txt"), "uno\ntres\ncuatro\n");
    git("mv", "viejo.txt", "con espacio y ñ.txt");
    writeFileSync(en("con espacio y ñ.txt"), `${long}otra\n`);
    rmSync(en("fuera.txt"));
    mkdirSync(en("sub"));
    writeFileSync(en("sub/nuevo.txt"), "a\nb\nsin salto");
    writeFileSync(en("sub/dato.bin"), Buffer.from([1, 0, 2]));
    writeFileSync(en("ignorado"), "x\n");

    // Desde una subcarpeta también sale todo el repositorio.
    const changes = (await readChanges(execute, en("sub")))!;
    assert.deepEqual(changes.files, [
        { path: "a.txt", kind: "modified", more: 2, less: 1 },
        { path: "con espacio y ñ.txt", before: "viejo.txt", kind: "renamed", more: 1, less: 0 },
        { path: "fuera.txt", kind: "deleted", more: 0, less: 1 },
        { path: "sub/dato.bin", kind: "added", more: 0, less: 0, untracked: true, opaque: true },
        { path: "sub/nuevo.txt", kind: "added", more: 3, less: 0, untracked: true },
    ]);
    assert.deepEqual(addUp(changes.files), { more: 6, less: 2 });

    const diff = (i: number) => readDiffOf(execute, changes, changes.files[i]!);
    assert.deepEqual(await diff(0), ["@@ -1,2 +1,3 @@", " uno", "-dos", "+tres", "+cuatro"]);
    assert.equal((await diff(1))!.at(-1), "+otra");
    assert.equal((await diff(1))!.filter((line) => /^[+-]/.test(line)).length, 1);
    assert.deepEqual(await diff(2), ["@@ -1 +0,0 @@", "-x"]);
    assert.equal(await diff(3), undefined);
    assert.deepEqual(await diff(4), ["@@ -0,0 +1,3 @@", "+a", "+b", "+sin salto"]);
});

test("sin commits compara con un repositorio vacío", async (t) => {
    const { folder, git } = createRepository(t);
    assert.deepEqual((await readChanges(execute, folder))!.files, []);
    writeFileSync(join(folder, "a"), "1\n2\n");
    writeFileSync(join(folder, "b"), "1\n");
    git("add", "a");
    const changes = (await readChanges(execute, folder))!;
    assert.deepEqual(changes.files.map(({ path, kind, more }) => [path, kind, more]), [
        ["a", "added", 2],
        ["b", "added", 1],
    ]);
    assert.deepEqual(await readDiffOf(execute, changes, changes.files[0]!), ["@@ -0,0 +1,2 @@", "+1", "+2"]);
});

test("fuera de un repositorio, o sin git, no hay cambios", async (t) => {
    const folder = mkdtempSync(join(tmpdir(), "qode-"));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    assert.equal(await readChanges(execute, folder), undefined);
    const noGit = async () => Promise.reject(new Error("ENOENT"));
    assert.equal(await readChanges(noGit, folder), undefined);
});

test("no ejecuta los programas que configure el repositorio ni se cuelga con tuberías", async (t) => {
    const { folder, git } = createRepository(t);
    const en = (path: string) => join(folder, path);
    writeFileSync(en("a.txt"), "uno\n");
    writeFileSync(en(".gitattributes"), "*.txt diff=malo\n");
    git("add", "-A");
    git("commit", "-qm", "start");
    const witness = en(".git/ejecutado");
    git("config", "diff.external", `touch ${witness}; true`);
    git("config", "diff.malo.textconv", `touch ${witness}; cat`);
    git("config", "core.fsmonitor", `touch ${witness}; true`);
    writeFileSync(en("a.txt"), "dos\n");
    execFileSync("mkfifo", [en("tuberia")]);
    const changes = (await readChanges(execute, folder))!;
    assert.deepEqual(await readDiffOf(execute, changes, changes.files[0]!), ["@@ -1 +1 @@", "-uno", "+dos"]);
    assert.equal(existsSync(witness), false);
});
