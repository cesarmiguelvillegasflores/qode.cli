import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { leerArboles, leerWorktrees } from "../../src/shared/changes.ts";
import type { Ejecutar } from "../../src/shared/git.ts";

const ejecutar: Ejecutar = (comando, args, { cwd }) =>
    new Promise((resolver) => {
        execFile(comando, args, { cwd }, (error, stdout) => resolver({ code: error ? 1 : 0, stdout }));
    });

test("lee cada worktree con su rama, su carpeta y sus cambios, primero el de aquí", async (t) => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "qode-")));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const git = (carpeta: string, ...args: string[]) =>
        execFileSync("git", ["-c", "user.name=x", "-c", "user.email=x@x", ...args], { cwd: carpeta, stdio: "pipe" });
    const principal = join(dir, "recetas");
    mkdirSync(join(principal, "sub"), { recursive: true });
    git(principal, "init", "-q", "-b", "main");
    writeFileSync(join(principal, "a.txt"), "a\n");
    git(principal, "add", ".");
    git(principal, "commit", "-qm", "x");
    git(principal, "worktree", "add", "-q", "-b", "fea/uno", "../recetas uno");
    git(principal, "worktree", "add", "-q", "--detach", "../suelto");
    git(principal, "worktree", "add", "-q", "-b", "perdida", "../perdido");
    rmSync(join(dir, "perdido"), { recursive: true });
    writeFileSync(join(dir, "recetas uno", "nuevo.txt"), "1\n2\n");

    const ver = async (carpeta: string) =>
        (await leerArboles(ejecutar, carpeta))!.map(({ nombre, rama, cambios }) => [
            nombre, rama, cambios.archivos.map(({ ruta }) => ruta),
        ]);
    const commit = git(principal, "rev-parse", "HEAD").toString().slice(0, 7);
    // También desde una carpeta de dentro.
    assert.deepEqual(await ver(join(principal, "sub")), [
        ["recetas", "main", []],
        ["recetas uno", "fea/uno", ["nuevo.txt"]],
        ["suelto", commit, []],
    ]);
    assert.deepEqual((await ver(join(dir, "recetas uno")))[0], ["recetas uno", "fea/uno", ["nuevo.txt"]]);
    assert.equal(await leerArboles(ejecutar, dir), undefined);
});

test("sin los repositorios sin archivos ni los que ya no están", () => {
    const salida = [
        ["worktree /r/x.git", "bare"],
        ["worktree /r/a", "HEAD 1234567890", "branch refs/heads/a"],
        ["worktree /r/b", "HEAD 1234567890", "detached", "prunable gitdir file points to non-existent location"],
    ].map((lineas) => `${lineas.join("\0")}\0\0`).join("");
    assert.deepEqual(leerWorktrees(salida), [{ ruta: "/r/a", rama: "a" }]);
    assert.deepEqual(leerWorktrees(""), []);
});
