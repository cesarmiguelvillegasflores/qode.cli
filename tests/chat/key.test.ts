import assert from "node:assert/strict";
import { test } from "node:test";
import { setKeybindings } from "@earendil-works/pi-tui";
import { effectOf } from "../../src/extensions/chat/key.ts";

// Pi no lo exporta.
const { KeybindingsManager: PiKeys } = await import(
    new URL("core/keybindings.js", import.meta.resolve("@earendil-works/pi-coding-agent")).href
);

setKeybindings(new PiKeys());

test("Enter empieza y se queda la tecla", () => {
    assert.equal(effectOf("\r"), "start");
    assert.equal(effectOf("\x1b[13u"), "start");
});

test("lo demás abre el chat y sigue su camino", () => {
    for (const data of ["h", "ñ", "/", "日本", "\x10", "\x08", "\x1b[104;5u", "\x1b[200~pegado\x1b[201~"]) {
        assert.equal(effectOf(data), "open", JSON.stringify(data));
    }
});

test("salir, soltar una tecla, el ratón y las respuestas de la terminal no lo abren", () => {
    const ignored = [
        "\x1b", "\x03", "\x04",
        // Suspender. En Windows, Ctrl+Z deshace.
        ...(process.platform === "win32" ? [] : ["\x1a"]),
        // Soltar la «a» con el protocolo de kitty.
        "\x1b[97;1:3u",
        // El ratón (moverse, la rueda), el foco y una respuesta.
        "\x1b[<35;10;5M", "\x1b[<64;10;5M", "\x1b[I", "\x1b[O", "\x1b[?62;4c", "\x1b]11;rgb:0000/0000/0000\x07",
    ];
    for (const data of ignored) {
        assert.equal(effectOf(data), "pass", JSON.stringify(data));
    }
});
