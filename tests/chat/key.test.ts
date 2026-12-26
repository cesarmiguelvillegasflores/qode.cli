import assert from "node:assert/strict";
import { test } from "node:test";
import { setKeybindings } from "@earendil-works/pi-tui";
import { effectOf } from "../../src/extensions/chat/key.ts";

// Pi does not export it.
const { KeybindingsManager: PiKeys } = await import(
    new URL("core/keybindings.js", import.meta.resolve("@earendil-works/pi-coding-agent")).href
);

setKeybindings(new PiKeys());

test("Enter starts and keeps the key", () => {
    assert.equal(effectOf("\r"), "start");
    assert.equal(effectOf("\x1b[13u"), "start");
});

test("anything else opens the chat and goes on its way", () => {
    for (const data of ["h", "ñ", "/", "日本", "\x10", "\x08", "\x1b[104;5u", "\x1b[200~pasted\x1b[201~"]) {
        assert.equal(effectOf(data), "open", JSON.stringify(data));
    }
});

test("exiting, releasing a key, the mouse and the terminal's replies do not open it", () => {
    const ignored = [
        "\x1b", "\x03", "\x04",
        // Suspend. On Windows, Ctrl+Z undoes.
        ...(process.platform === "win32" ? [] : ["\x1a"]),
        // Releasing "a" with the kitty protocol.
        "\x1b[97;1:3u",
        // The mouse (moving, the wheel), focus and a reply.
        "\x1b[<35;10;5M", "\x1b[<64;10;5M", "\x1b[I", "\x1b[O", "\x1b[?62;4c", "\x1b]11;rgb:0000/0000/0000\x07",
    ];
    for (const data of ignored) {
        assert.equal(effectOf(data), "pass", JSON.stringify(data));
    }
});
