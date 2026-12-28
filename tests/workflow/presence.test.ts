import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { isShared, readPresences, removePresence, savePresence } from "../../src/extensions/workflow/presence.ts";

function folderFor(t: TestContext) {
    const folder = mkdtempSync(join(tmpdir(), "qode-live-"));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    return folder;
}

test("those open are read, and what an ended one left is deleted", (t) => {
    const folder = folderFor(t);
    savePresence({ pid: 1, root: "/p" }, folder);
    savePresence({ pid: 2, root: "/p" }, folder);
    writeFileSync(join(folder, "3.json"), "{broken");

    assert.deepEqual(readPresences(folder, (pid) => pid !== 2, 0), [{ pid: 1, root: "/p" }]);
    removePresence(1, folder);
    assert.deepEqual(readdirSync(folder), ["3.json"]);
});

test("what was written before the computer started is of a process that is gone", (t) => {
    const folder = folderFor(t);
    savePresence({ pid: 1, root: "/p" }, folder, 1000);
    assert.deepEqual(readPresences(folder, () => true, 2000), []);
    assert.deepEqual(readdirSync(folder), []);
});

test("a working copy is shared if another process works in it", () => {
    const open = [{ pid: process.pid, root: "/p" }, { pid: 1, root: "/q" }];
    assert.equal(isShared("/p", open), false);
    assert.equal(isShared("/q", open), true);
});
