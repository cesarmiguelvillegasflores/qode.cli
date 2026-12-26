import assert from "node:assert/strict";
import { chmodSync, lstatSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { save, read } from "../../../src/shared/editor/disk.ts";

function folder(t: TestContext) {
    const path = mkdtempSync(join(tmpdir(), "qode-"));
    t.after(() => rmSync(path, { recursive: true, force: true }));
    return path;
}

async function open(path: string) {
    const wasRead = await read(path);
    assert.ok("bytes" in wasRead);
    return wasRead;
}

test("says why it cannot be opened", async (t) => {
    const dir = folder(t);
    const reason = async (name: string, content?: string | Buffer) => {
        const path = join(dir, name);
        if (content !== undefined) {
            writeFileSync(path, content);
        }
        const wasRead = await read(path);
        return "reason" in wasRead ? wasRead.reason : undefined;
    };
    assert.equal(await reason("nothing"), "doesNotExist");
    assert.equal(await reason("."), "notAFile");
    assert.equal(await reason("bin", Buffer.from([1, 0, 2])), "binary");
    assert.equal(await reason("latin1", Buffer.from("ñ", "latin1")), "encodingName");
    assert.equal(await reason("large", "a\n".repeat(600_000)), "large");
    assert.equal(await reason("min.js", "a".repeat(20_000)), "longLine");
    assert.equal(await reason("empty", ""), undefined);
});

test("saves into the same file: keeps the permissions and the link", async (t) => {
    const dir = folder(t);
    const real = join(dir, "real");
    const link = join(dir, "link");
    writeFileSync(real, "\ufeffone\r\n");
    chmodSync(real, 0o755);
    symlinkSync(real, link);
    const { content, bytes } = await open(link);
    assert.equal((await save(link, `${content}two`, bytes)).kind, "saved");
    assert.equal(readFileSync(real, "utf8"), "\ufeffone\r\ntwo");
    // Windows has no execute permission.
    if (process.platform !== "win32") {
        assert.equal(statSync(real).mode & 0o777, 0o755);
    }
    assert.ok(lstatSync(link).isSymbolicLink());
});

test("does not overwrite what another changed or deleted, unless asked", async (t) => {
    const path = join(folder(t), "a");
    writeFileSync(path, "one");
    const { bytes } = await open(path);
    writeFileSync(path, "other");
    assert.equal((await save(path, "mine", bytes)).kind, "changed");
    assert.equal(readFileSync(path, "utf8"), "other");
    assert.equal((await save(path, "mine", bytes, true)).kind, "saved");
    assert.equal(readFileSync(path, "utf8"), "mine");
    unlinkSync(path);
    assert.equal((await save(path, "mine", bytes)).kind, "changed");
});

test("without write permission says so and loses nothing", { skip: process.getuid?.() === 0 }, async (t) => {
    const path = join(folder(t), "a");
    writeFileSync(path, "one");
    chmodSync(path, 0o444);
    const { bytes } = await open(path);
    assert.equal((await save(path, "two", bytes)).kind, "error");
    assert.equal(readFileSync(path, "utf8"), "one");
});
