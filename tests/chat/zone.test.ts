import assert from "node:assert/strict";
import { test } from "node:test";
import { objectFits, withNull, indentFor } from "../../src/extensions/chat/zone.ts";

const DRAWING = ["AAAAAAA", "BBBBBBB", "CCCCCCC"];

test("una terminal estrecha no pierde columnas", () => {
    assert.equal(indentFor(54), 0);
    assert.equal(indentFor(55), 10);
    assert.equal(indentFor(54, 6), 0);
    // Con el objeto, al chat le quedan las mismas columnas.
    assert.equal(objectFits(60), false);
    assert.equal(objectFits(61), true);
    assert.equal(indentFor(61, 6), 16);
});

test("corre todas las líneas lo mismo y pone null junto a las suyas", () => {
    assert.deepEqual(withNull(["1", "2", "3", "4"], DRAWING, 1, 10), [
        "          1",
        " AAAAAAA  2",
        " BBBBBBB  3",
        " CCCCCCC  4",
    ]);
});

test("sin null deja el hueco, y no se rompe si empieza antes", () => {
    assert.deepEqual(withNull(["1"], [], 0, 10), ["          1"]);
    assert.deepEqual(withNull(["1", "2"], DRAWING, -2, 10), [" CCCCCCC  1", "          2"]);
});
