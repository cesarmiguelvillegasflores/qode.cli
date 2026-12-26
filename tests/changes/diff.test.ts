import assert from "node:assert/strict";
import { test } from "node:test";
import { readLines, split } from "../../src/extensions/changes/diff.ts";

test("numera cada lado y reconoce cada línea", () => {
    const lines = readLines([
        "@@ -3,3 +3,3 @@ function f()",
        " a",
        "-b",
        "+c",
        " d",
        "@@ -20 +20,2 @@",
        "+--- no es una cabecera",
        "\\ No newline at end of file",
    ]);
    assert.deepEqual(lines.map(({ kind, num, text }) => [kind, num, text]), [
        ["chunk", undefined, "function f()"],
        ["equal", 3, "a"],
        ["less", 4, "b"],
        ["more", 4, "c"],
        ["equal", 5, "d"],
        ["chunk", undefined, ""],
        ["more", 20, "--- no es una cabecera"],
        ["notice", undefined, " No newline at end of file"],
    ]);
});

test("quita el final de línea de Windows y ningún otro parte la línea", () => {
    assert.equal(readLines(["+\ta\rb\r"])[0]!.text, "\ta␍b");
});

test("parte las líneas largas sin perder nada ni pasarse", () => {
    assert.deepEqual(split("abcdef", 4), ["abcd", "ef"]);
    assert.deepEqual(split("日本語", 5), ["日本", "語"]);
    assert.deepEqual(split("", 5), [""]);
    // Un carácter más ancho que el sitio no se queda sin terminar.
    assert.deepEqual(split("日本", 1), ["日", "本"]);
});
