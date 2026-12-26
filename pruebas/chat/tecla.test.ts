import assert from "node:assert/strict";
import { test } from "node:test";
import { setKeybindings } from "@earendil-works/pi-tui";
import { efectoDe } from "../../src/extensiones/chat/tecla.ts";

// Pi no lo exporta.
const { KeybindingsManager: TeclasDePi } = await import(
    new URL("core/keybindings.js", import.meta.resolve("@earendil-works/pi-coding-agent")).href
);

setKeybindings(new TeclasDePi());

test("Enter empieza y se queda la tecla", () => {
    assert.equal(efectoDe("\r"), "empezar");
    assert.equal(efectoDe("\x1b[13u"), "empezar");
});

test("lo demás abre el chat y sigue su camino", () => {
    for (const datos of ["h", "ñ", "/", "日本", "\x10", "\x08", "\x1b[104;5u", "\x1b[200~pegado\x1b[201~"]) {
        assert.equal(efectoDe(datos), "abrir", JSON.stringify(datos));
    }
});

test("salir, soltar una tecla, el ratón y las respuestas de la terminal no lo abren", () => {
    const ignoradas = [
        "\x1b", "\x03", "\x04",
        // Suspender. En Windows, Ctrl+Z deshace.
        ...(process.platform === "win32" ? [] : ["\x1a"]),
        // Soltar la «a» con el protocolo de kitty.
        "\x1b[97;1:3u",
        // El ratón (moverse, la rueda), el foco y una respuesta.
        "\x1b[<35;10;5M", "\x1b[<64;10;5M", "\x1b[I", "\x1b[O", "\x1b[?62;4c", "\x1b]11;rgb:0000/0000/0000\x07",
    ];
    for (const datos of ignoradas) {
        assert.equal(efectoDe(datos), "pasar", JSON.stringify(datos));
    }
});
