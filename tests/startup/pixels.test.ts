import assert from "node:assert/strict";
import { test } from "node:test";
import { toHalves } from "../../src/extensions/startup/pixels.ts";

test("convierte cada par de filas en una línea de medios bloques", () => {
    assert.deepEqual(toHalves(["#.#.", "##.."]), ["█▄▀ "]);
    // Una fila suelta al final ocupa la mitad de arriba.
    assert.deepEqual(toHalves(["#.", ".#", "##"]), ["▀▄", "▀▀"]);
    // Las filas cortas se completan con vacío.
    assert.deepEqual(toHalves(["#", "##"]), ["█▄"]);
    assert.deepEqual(toHalves([]), []);
});
