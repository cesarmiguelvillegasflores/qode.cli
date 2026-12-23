import assert from "node:assert/strict";
import { test } from "node:test";
import { LETRAS, LOGO } from "../../src/extensiones/inicio/logo.ts";

test("las letras forman un rectángulo de píxeles", () => {
    assert.equal(LETRAS.length, 16);
    assert.ok(LETRAS.every((fila) => fila.length === LETRAS[0]?.length));
    assert.ok(LETRAS.every((fila) => /^[#.]+$/.test(fila)));
});

test("el logo dice qode.cli", () => {
    assert.deepEqual(LOGO, [
        "                          ██                        ██  ██",
        "                          ██                        ██    ",
        "▄███████  ▄██████▄  ▄███████  ▄██████▄    ▄███████  ██  ██",
        "██    ██  ██    ██  ██    ██  ██▄▄▄▄██    ██        ██  ██",
        "██    ██  ██    ██  ██    ██  ██▀▀▀▀▀▀    ██        ██  ██",
        "▀███████  ▀██████▀  ▀███████  ▀██████▀ ██ ▀███████  ██  ██",
        "      ██                                                  ",
        "      ██                                                  ",
    ]);
});
