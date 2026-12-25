import assert from "node:assert/strict";
import { test } from "node:test";
import { cabeObjeto, conNull, sangriaPara } from "../../src/extensiones/chat/zona.ts";

const DIBUJO = ["AAAAAAA", "BBBBBBB", "CCCCCCC"];

test("una terminal estrecha no pierde columnas", () => {
    assert.equal(sangriaPara(54), 0);
    assert.equal(sangriaPara(55), 10);
    assert.equal(sangriaPara(54, 6), 0);
    // Con el objeto, al chat le quedan las mismas columnas.
    assert.equal(cabeObjeto(60), false);
    assert.equal(cabeObjeto(61), true);
    assert.equal(sangriaPara(61, 6), 16);
});

test("corre todas las líneas lo mismo y pone null junto a las suyas", () => {
    assert.deepEqual(conNull(["1", "2", "3", "4"], DIBUJO, 1, 10), [
        "          1",
        " AAAAAAA  2",
        " BBBBBBB  3",
        " CCCCCCC  4",
    ]);
});

test("sin null deja el hueco, y no se rompe si empieza antes", () => {
    assert.deepEqual(conNull(["1"], [], 0, 10), ["          1"]);
    assert.deepEqual(conNull(["1", "2"], DIBUJO, -2, 10), [" CCCCCCC  1", "          2"]);
});
