import assert from "node:assert/strict";
import { test } from "node:test";
import { esTeclaAyuda } from "../../src/extensiones/ayuda/tecla.ts";

const KITTY = "\x1b[104;5u";

test("ctrl+h con el protocolo de kitty abre siempre la ayuda", () => {
    assert.equal(esTeclaAyuda(KITTY, false, {}), true);
    assert.equal(esTeclaAyuda(KITTY, true, { WT_SESSION: "1" }), true);
});

test("el 0x08 de las terminales antiguas solo abre con el campo vacío", () => {
    assert.equal(esTeclaAyuda("\x08", true, {}), true);
    assert.equal(esTeclaAyuda("\x08", false, {}), false);
    // En Windows Terminal es Ctrl+Retroceso.
    assert.equal(esTeclaAyuda("\x08", true, { WT_SESSION: "1" }), false);
});

test("retroceso y otras teclas no son la ayuda", () => {
    assert.equal(esTeclaAyuda("\x7f", true, {}), false);
    assert.equal(esTeclaAyuda("h", true, {}), false);
    assert.equal(esTeclaAyuda("\x10", true, {}), false);
});
