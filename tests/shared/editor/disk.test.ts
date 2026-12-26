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

test("dice por qué no se puede abrir", async (t) => {
    const dir = folder(t);
    const reason = async (name: string, content?: string | Buffer) => {
        const path = join(dir, name);
        if (content !== undefined) {
            writeFileSync(path, content);
        }
        const wasRead = await read(path);
        return "reason" in wasRead ? wasRead.reason : undefined;
    };
    assert.equal(await reason("nada"), "doesNotExist");
    assert.equal(await reason("."), "notAFile");
    assert.equal(await reason("bin", Buffer.from([1, 0, 2])), "binary");
    assert.equal(await reason("latin1", Buffer.from("ñ", "latin1")), "encodingName");
    assert.equal(await reason("large", "a\n".repeat(600_000)), "large");
    assert.equal(await reason("min.js", "a".repeat(20_000)), "longLine");
    assert.equal(await reason("vacio", ""), undefined);
});

test("guarda en el mismo archivo: conserva los permisos y el enlace", async (t) => {
    const dir = folder(t);
    const real = join(dir, "real");
    const link = join(dir, "enlace");
    writeFileSync(real, "\ufeffuno\r\n");
    chmodSync(real, 0o755);
    symlinkSync(real, link);
    const { content, bytes } = await open(link);
    assert.equal((await save(link, `${content}dos`, bytes)).kind, "saved");
    assert.equal(readFileSync(real, "utf8"), "\ufeffuno\r\ndos");
    // Windows no tiene permiso de ejecución.
    if (process.platform !== "win32") {
        assert.equal(statSync(real).mode & 0o777, 0o755);
    }
    assert.ok(lstatSync(link).isSymbolicLink());
});

test("no pisa lo que otro cambió o borró, salvo que se lo pidan", async (t) => {
    const path = join(folder(t), "a");
    writeFileSync(path, "uno");
    const { bytes } = await open(path);
    writeFileSync(path, "otro");
    assert.equal((await save(path, "mio", bytes)).kind, "changed");
    assert.equal(readFileSync(path, "utf8"), "otro");
    assert.equal((await save(path, "mio", bytes, true)).kind, "saved");
    assert.equal(readFileSync(path, "utf8"), "mio");
    unlinkSync(path);
    assert.equal((await save(path, "mio", bytes)).kind, "changed");
});

test("sin permiso de escritura lo dice y no pierde nada", { skip: process.getuid?.() === 0 }, async (t) => {
    const path = join(folder(t), "a");
    writeFileSync(path, "uno");
    chmodSync(path, 0o444);
    const { bytes } = await open(path);
    assert.equal((await save(path, "dos", bytes)).kind, "error");
    assert.equal(readFileSync(path, "utf8"), "uno");
});
