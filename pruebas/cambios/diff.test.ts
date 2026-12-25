import assert from "node:assert/strict";
import { test } from "node:test";
import { leerLineas, partir } from "../../src/extensiones/cambios/diff.ts";

test("numera cada lado y reconoce cada línea", () => {
    const lineas = leerLineas([
        "@@ -3,3 +3,3 @@ function f()",
        " a",
        "-b",
        "+c",
        " d",
        "@@ -20 +20,2 @@",
        "+--- no es una cabecera",
        "\\ No newline at end of file",
    ]);
    assert.deepEqual(lineas.map(({ tipo, numero, texto }) => [tipo, numero, texto]), [
        ["trozo", undefined, "function f()"],
        ["igual", 3, "a"],
        ["menos", 4, "b"],
        ["mas", 4, "c"],
        ["igual", 5, "d"],
        ["trozo", undefined, ""],
        ["mas", 20, "--- no es una cabecera"],
        ["aviso", undefined, " No newline at end of file"],
    ]);
});

test("muestra las secuencias de control en vez de ejecutarlas", () => {
    assert.equal(leerLineas(["+\ta\x1b[2Jb\r"])[0]!.texto, "    a\\u001b[2Jb");
});

test("parte las líneas largas sin perder nada ni pasarse", () => {
    assert.deepEqual(partir("abcdef", 4), ["abcd", "ef"]);
    assert.deepEqual(partir("日本語", 5), ["日本", "語"]);
    assert.deepEqual(partir("", 5), [""]);
    // Un carácter más ancho que el sitio no se queda sin terminar.
    assert.deepEqual(partir("日本", 1), ["日", "本"]);
});
