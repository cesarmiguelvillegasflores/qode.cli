import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { desplazamientoX, reservarIzquierda } from "../../src/shared/side.ts";

afterEach(() => reservarIzquierda(0));

test("sin reserva los paneles quedan centrados", () => {
    assert.equal(desplazamientoX(66, 110), 0);
});

test("con reserva se corren lo justo, sin salirse por la derecha", () => {
    reservarIzquierda(40);
    // A la izquierda caben 67: no se mueve.
    assert.equal(desplazamientoX(66, 200), 0);
    // Caben 22 y faltan 18.
    assert.equal(desplazamientoX(66, 110), 18);
    // Solo puede correrse hasta el borde.
    assert.equal(desplazamientoX(102, 110), 4);
    assert.equal(desplazamientoX(110, 110), 0);
});
