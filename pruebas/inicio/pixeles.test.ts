import assert from "node:assert/strict";
import { test } from "node:test";
import { aMedios } from "../../src/extensiones/inicio/pixeles.ts";

test("convierte cada par de filas en una línea de medios bloques", () => {
    assert.deepEqual(aMedios(["#.#.", "##.."]), ["█▄▀ "]);
    // Una fila suelta al final ocupa la mitad de arriba.
    assert.deepEqual(aMedios(["#.", ".#", "##"]), ["▀▄", "▀▀"]);
    // Las filas cortas se completan con vacío.
    assert.deepEqual(aMedios(["#", "##"]), ["█▄"]);
    assert.deepEqual(aMedios([]), []);
});
