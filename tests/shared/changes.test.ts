import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readChanges, readDiffOf, addUp } from "../../src/shared/changes.ts";
import { createRepository, execute } from "./repository.ts";

const long = Array.from({ length: 20 }, (_, i) => `line ${i}\n`).join("");

test("counts what is modified, new, deleted, renamed and binary", async (t) => {
    const { folder, git } = createRepository(t);
    const en = (path: string) => join(folder, path);
    writeFileSync(en("a.txt"), "one\ntwo\n");
    writeFileSync(en("old.txt"), long);
    writeFileSync(en("gone.txt"), "x\n");
    writeFileSync(en(".gitignore"), "ignored\n");
    git("add", "-A");
    git("commit", "-qm", "start");
    writeFileSync(en("a.txt"), "one\nthree\nfour\n");
    git("mv", "old.txt", "big space and ñ.txt");
    writeFileSync(en("big space and ñ.txt"), `${long}other\n`);
    rmSync(en("gone.txt"));
    mkdirSync(en("sub"));
    writeFileSync(en("sub/new.txt"), "a\nb\nno break");
    writeFileSync(en("sub/data.bin"), Buffer.from([1, 0, 2]));
    writeFileSync(en("ignored"), "x\n");

    // From a subfolder the whole repository comes out too.
    const changes = (await readChanges(execute, en("sub")))!;
    assert.deepEqual(changes.files, [
        { path: "a.txt", kind: "modified", more: 2, less: 1 },
        { path: "big space and ñ.txt", before: "old.txt", kind: "renamed", more: 1, less: 0 },
        { path: "gone.txt", kind: "deleted", more: 0, less: 1 },
        { path: "sub/data.bin", kind: "added", more: 0, less: 0, untracked: true, opaque: true },
        { path: "sub/new.txt", kind: "added", more: 3, less: 0, untracked: true },
    ]);
    assert.deepEqual(addUp(changes.files), { more: 6, less: 2 });

    const diff = (i: number) => readDiffOf(execute, changes, changes.files[i]!);
    assert.deepEqual(await diff(0), ["@@ -1,2 +1,3 @@", " one", "-two", "+three", "+four"]);
    assert.equal((await diff(1))!.at(-1), "+other");
    assert.equal((await diff(1))!.filter((line) => /^[+-]/.test(line)).length, 1);
    assert.deepEqual(await diff(2), ["@@ -1 +0,0 @@", "-x"]);
    assert.equal(await diff(3), undefined);
    assert.deepEqual(await diff(4), ["@@ -0,0 +1,3 @@", "+a", "+b", "+no break"]);
});

test("without commits compares with an empty repository", async (t) => {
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

test("outside a repository, or without git, there are no changes", async (t) => {
    const folder = mkdtempSync(join(tmpdir(), "qode-"));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    assert.equal(await readChanges(execute, folder), undefined);
    const noGit = async () => Promise.reject(new Error("ENOENT"));
    assert.equal(await readChanges(noGit, folder), undefined);
});

test("does not run the programs the repository configures nor hang on pipes", async (t) => {
    const { folder, git } = createRepository(t);
    const en = (path: string) => join(folder, path);
    writeFileSync(en("a.txt"), "one\n");
    writeFileSync(en(".gitattributes"), "*.txt diff=malo\n");
    git("add", "-A");
    git("commit", "-qm", "start");
    const witness = en(".git/executed");
    git("config", "diff.external", `touch ${witness}; true`);
    git("config", "diff.malo.textconv", `touch ${witness}; cat`);
    git("config", "core.fsmonitor", `touch ${witness}; true`);
    writeFileSync(en("a.txt"), "two\n");
    execFileSync("mkfifo", [en("pipe")]);
    const changes = (await readChanges(execute, folder))!;
    assert.deepEqual(await readDiffOf(execute, changes, changes.files[0]!), ["@@ -1 +1 @@", "-one", "+two"]);
    assert.equal(existsSync(witness), false);
});
