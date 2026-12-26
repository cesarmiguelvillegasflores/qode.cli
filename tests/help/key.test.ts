import assert from "node:assert/strict";
import { test } from "node:test";
import { isHelpKey } from "../../src/extensions/help/key.ts";

const KITTY = "\x1b[104;5u";

test("ctrl+h con el protocolo de kitty abre siempre la ayuda", () => {
    assert.equal(isHelpKey(KITTY, false, {}), true);
    assert.equal(isHelpKey(KITTY, true, { WT_SESSION: "1" }), true);
});

test("el 0x08 de las terminales antiguas solo abre con el campo vacío", () => {
    assert.equal(isHelpKey("\x08", true, {}), true);
    assert.equal(isHelpKey("\x08", false, {}), false);
    // En Windows Terminal es Ctrl+Retroceso.
    assert.equal(isHelpKey("\x08", true, { WT_SESSION: "1" }), false);
});

test("retroceso y otras teclas no son la ayuda", () => {
    assert.equal(isHelpKey("\x7f", true, {}), false);
    assert.equal(isHelpKey("h", true, {}), false);
    assert.equal(isHelpKey("\x10", true, {}), false);
});
