import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { guardarContraidos, leerContraidos } from "../../src/extensiones/lateral/ajuste.ts";

test("recuerda los contraídos sin tocar los demás ajustes", (t) => {
    const carpeta = mkdtempSync(join(tmpdir(), "qode-"));
    t.after(() => rmSync(carpeta, { recursive: true, force: true }));
    const ruta = join(carpeta, "qode.json");
    assert.deepEqual([...leerContraidos(ruta)], []);

    writeFileSync(ruta, '{"language":"es"}');
    guardarContraidos(ruta, new Set(["todos", "estado"]));
    assert.deepEqual([...leerContraidos(ruta)], ["estado", "todos"]);
    assert.equal(JSON.parse(readFileSync(ruta, "utf8")).language, "es");

    writeFileSync(ruta, '{"collapsedPanels":["todos","otro",3]}');
    assert.deepEqual([...leerContraidos(ruta)], ["todos"]);

    writeFileSync(ruta, "{ dañado");
    assert.deepEqual([...leerContraidos(ruta)], []);
    assert.throws(() => guardarContraidos(ruta, new Set()));
    assert.equal(readFileSync(ruta, "utf8"), "{ dañado");
});
