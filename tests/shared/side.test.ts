import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { scrollX, reserveLeft } from "../../src/shared/side.ts";

afterEach(() => reserveLeft(0));

test("sin reserva los paneles quedan centrados", () => {
    assert.equal(scrollX(66, 110), 0);
});

test("con reserva se corren lo justo, sin salirse por la derecha", () => {
    reserveLeft(40);
    // A la izquierda caben 67: no se mueve.
    assert.equal(scrollX(66, 200), 0);
    // Caben 22 y faltan 18.
    assert.equal(scrollX(66, 110), 18);
    // Solo puede correrse hasta el borde.
    assert.equal(scrollX(102, 110), 4);
    assert.equal(scrollX(110, 110), 0);
});
