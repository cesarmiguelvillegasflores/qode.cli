import assert from "node:assert/strict";
import { test } from "node:test";
import { conNull, sangriaPara } from "../../src/extensiones/chat/zona.ts";

const plano = (texto: string) => texto;
const DIBUJO = ["AAAAAAA", "BBBBBBB", "CCCCCCC"];

test("una terminal estrecha no pierde columnas", () => {
    assert.equal(sangriaPara(59), 0);
    assert.equal(sangriaPara(60), 10);
});

test("corre todas las líneas lo mismo y pone null junto a las suyas", () => {
    assert.deepEqual(conNull(["1", "2", "3", "4"], DIBUJO, 1, plano), [
        "          1",
        " AAAAAAA  2",
        " BBBBBBB  3",
        " CCCCCCC  4",
    ]);
});

test("sin null deja el hueco, y no se rompe si empieza antes", () => {
    assert.deepEqual(conNull(["1"], [], 0, plano), ["          1"]);
    assert.deepEqual(conNull(["1", "2"], DIBUJO, -2, plano), [" CCCCCCC  1", "          2"]);
});
