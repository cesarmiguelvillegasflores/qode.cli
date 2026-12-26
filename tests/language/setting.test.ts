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

test("guarda y lee el idioma, creando la carpeta si falta", (t) => {
    const path = join(folder(t), "new", "qode.json");
    assert.equal(readLanguage(path), undefined);
    saveLanguage(path, "es");
    assert.equal(readLanguage(path), "es");
});

test("conserva las demás claves", (t) => {
    const path = join(folder(t), "qode.json");
    writeFileSync(path, '{"other": [1], "language": "en"}');
    saveLanguage(path, "es");
    assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), { other: [1], language: "es" });
});

test("un archivo dañado se ignora al leer y no se sobrescribe", (t) => {
    const path = join(folder(t), "qode.json");
    for (const content of ["{roto", "[]", "null", ""]) {
        writeFileSync(path, content);
        assert.equal(readLanguage(path), undefined);
        assert.throws(() => saveLanguage(path, "es"));
        assert.equal(readFileSync(path, "utf8"), content);
    }
    writeFileSync(path, '{"language": "fr"}');
    assert.equal(readLanguage(path), undefined);
});
