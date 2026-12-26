import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { documentPath, isDone, listWorks, readText, writeText } from "../../src/extensions/workflow/documents.ts";

function folder(t: TestContext) {
    const path = realpathSync(mkdtempSync(join(tmpdir(), "qode-doc-")));
    t.after(() => rmSync(path, { recursive: true, force: true }));
    return path;
}

test("writes and lists the documents of odd/tasks", (t) => {
    const root = folder(t);
    assert.deepEqual(listWorks(root), []);
    assert.equal(readText(root, "a"), undefined);
    writeText(root, "a", "# A\n\n## Tasks\n\n- [x] one\n", { isNew: true });
    assert.throws(() => writeText(root, "a", "# B\n", { isNew: true }), /EEXIST/);
    writeFileSync(join(root, "odd", "tasks", "Not A Name.md"), "# x\n");
    const works = listWorks(root);
    assert.deepEqual(works.map(({ name, title }) => [name, title]), [["a", "A"]]);
    assert.ok(isDone(works[0]!));
});

test("a name cannot leave odd/tasks", (t) => {
    const root = folder(t);
    for (const name of ["../a", "a/b", "A", "", ".hidden", "a".repeat(65)]) {
        assert.throws(() => documentPath(root, name), /not a valid name/, name);
    }
});

// Symbolic links need a permission on Windows.
test("a symbolic link is neither read nor written", { skip: process.platform === "win32" }, (t) => {
    const root = folder(t);
    const outside = folder(t);
    const secret = join(outside, "secret");
    writeFileSync(secret, "keep");
    mkdirSync(join(root, "odd", "tasks"), { recursive: true });
    symlinkSync(secret, join(root, "odd", "tasks", "leak.md"));
    symlinkSync(join(outside, "missing"), join(root, "odd", "tasks", "broken.md"));
    assert.throws(() => writeText(root, "leak", "x"), /symbolic link/);
    assert.throws(() => readText(root, "leak"), /symbolic link/);
    assert.throws(() => writeText(root, "broken", "x"));
    assert.deepEqual(listWorks(root), []);
    assert.equal(readFileSync(secret, "utf8"), "keep");

    const other = folder(t);
    symlinkSync(outside, join(other, "odd"));
    assert.throws(() => writeText(other, "a", "x"), /symbolic link/);
});
