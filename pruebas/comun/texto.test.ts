import assert from "node:assert/strict";
import { test } from "node:test";
import { escapar, escaparLinea, recortar } from "../../src/comun/texto.ts";

test("escapa los caracteres de control y bidireccionales", () => {
    assert.equal(escapar("a\u001b[2K\u202eb"), "a\\u001b[2K\\u202eb");
    assert.equal(escapar("ñ 日本 👍\n\tb"), "ñ 日本 👍\n\tb");
});

test("escaparLinea no deja saltos ni tabuladores", () => {
    assert.equal(escaparLinea("a\n\tb\r"), "a\\n\\tb\\u000d");
});

test("recortar deja el texto en el ancho con «…» en el lado recortado", () => {
    assert.equal(recortar("abcdef", 6, "final"), "abcdef");
    assert.equal(recortar("abcdef", 4, "final"), "abc…");
    assert.equal(recortar("abcdef", 4, "inicio"), "…def");
    assert.equal(recortar("日本語", 4, "inicio"), "…語");
    assert.equal(recortar("abc", 0, "final"), "");
});
