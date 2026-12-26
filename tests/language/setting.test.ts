import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { saveLanguage, readLanguage } from "../../src/extensions/language/setting.ts";

function folder(t: TestContext) {
    const path = mkdtempSync(join(tmpdir(), "qode-"));
    t.after(() => rmSync(path, { recursive: true }));
    return path;
}

test("saves and reads the language, creating the folder if missing", (t) => {
    const path = join(folder(t), "new", "qode.json");
    assert.equal(readLanguage(path), undefined);
    saveLanguage(path, "es");
    assert.equal(readLanguage(path), "es");
});

test("keeps the other keys", (t) => {
    const path = join(folder(t), "qode.json");
    writeFileSync(path, '{"other": [1], "language": "en"}');
    saveLanguage(path, "es");
    assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), { other: [1], language: "es" });
});

test("a damaged file is ignored when reading and is not overwritten", (t) => {
    const path = join(folder(t), "qode.json");
    for (const content of ["{broken", "[]", "null", ""]) {
        writeFileSync(path, content);
        assert.equal(readLanguage(path), undefined);
        assert.throws(() => saveLanguage(path, "es"));
        assert.equal(readFileSync(path, "utf8"), content);
    }
    writeFileSync(path, '{"language": "fr"}');
    assert.equal(readLanguage(path), undefined);
});
