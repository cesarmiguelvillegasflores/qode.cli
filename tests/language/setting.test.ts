import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { guardarIdioma, leerIdioma } from "../../src/extensions/language/setting.ts";

function carpeta(t: TestContext) {
    const ruta = mkdtempSync(join(tmpdir(), "qode-"));
    t.after(() => rmSync(ruta, { recursive: true }));
    return ruta;
}

test("guarda y lee el idioma, creando la carpeta si falta", (t) => {
    const ruta = join(carpeta(t), "nueva", "qode.json");
    assert.equal(leerIdioma(ruta), undefined);
    guardarIdioma(ruta, "es");
    assert.equal(leerIdioma(ruta), "es");
});

test("conserva las demás claves", (t) => {
    const ruta = join(carpeta(t), "qode.json");
    writeFileSync(ruta, '{"otra": [1], "language": "en"}');
    guardarIdioma(ruta, "es");
    assert.deepEqual(JSON.parse(readFileSync(ruta, "utf8")), { otra: [1], language: "es" });
});

test("un archivo dañado se ignora al leer y no se sobrescribe", (t) => {
    const ruta = join(carpeta(t), "qode.json");
    for (const contenido of ["{roto", "[]", "null", ""]) {
        writeFileSync(ruta, contenido);
        assert.equal(leerIdioma(ruta), undefined);
        assert.throws(() => guardarIdioma(ruta, "es"));
        assert.equal(readFileSync(ruta, "utf8"), contenido);
    }
    writeFileSync(ruta, '{"language": "fr"}');
    assert.equal(leerIdioma(ruta), undefined);
});
