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
    const leer = () => [...leerContraidos(ruta)];
    assert.deepEqual(leer(), ["archivos", "sesiones"]);

    writeFileSync(ruta, '{"language":"es"}');
    guardarContraidos(ruta, new Set(["todos"]));
    assert.deepEqual(leer(), ["todos"]);
    assert.equal(JSON.parse(readFileSync(ruta, "utf8")).language, "es");

    // El ajuste de antes no sabía de los paneles nuevos.
    writeFileSync(ruta, '{"collapsedPanels":["todos","otro",3]}');
    assert.deepEqual(leer(), ["todos", "archivos", "sesiones"]);
    guardarContraidos(ruta, new Set());
    assert.deepEqual(leer(), []);

    writeFileSync(ruta, '{"sidePanels":{"estado":"collapsed","todos":7}}');
    assert.deepEqual(leer(), ["estado", "archivos", "sesiones"]);

    writeFileSync(ruta, "{ dañado");
    assert.deepEqual(leer(), ["archivos", "sesiones"]);
    assert.throws(() => guardarContraidos(ruta, new Set()));
    assert.equal(readFileSync(ruta, "utf8"), "{ dañado");
});
