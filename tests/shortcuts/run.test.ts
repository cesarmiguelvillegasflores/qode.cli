import assert from "node:assert/strict";
import { test } from "node:test";
import { TuiAltScreen, TuiMainScreen, matchesKey } from "@earendil-works/pi-tui";
import type { EditorComponent, KeyId, KeybindingsManager, TUI } from "@earendil-works/pi-tui";
import { readShortcuts } from "../../src/extensions/shortcuts/catalog.ts";
import { execute, sequenceOf } from "../../src/extensions/shortcuts/run.ts";

const { KeybindingsManager: PiKeys } = await import(
    new URL("core/keybindings.js", import.meta.resolve("@earendil-works/pi-coding-agent")).href
);

test("Pi reconoce la secuencia de cada tecla de sus atajos", () => {
    const fromPi: KeybindingsManager = new PiKeys();
    const keys = readShortcuts((action) => fromPi.getKeys(action as never), true)
        .filter(({ writing }) => writing === undefined)
        .flatMap((shortcut) => shortcut.keys);
    const more = ["ctrl++", "super+f12", "f3", "alt+space", "shift+insert", "ctrl+shift+a", "esc"];
    for (const key of [...keys, ...more]) {
        assert.ok(matchesKey(sequenceOf(key)!, key as KeyId), key);
    }
    assert.equal(sequenceOf("clear"), undefined);
});

test("las dos TUI de Pi tienen el método por el que entran las teclas", () => {
    for (const { prototype } of [TuiAltScreen, TuiMainScreen]) {
        assert.equal(typeof (prototype as any).handleTerminalInput, "function");
    }
});

function prepare(text: string) {
    const pressedOnes: string[] = [];
    const tui = { handleTerminalInput: (d: string) => pressedOnes.push(d), requestRender() {} };
    const editor = { getText: () => text, setText: (added: string) => (text = added) };
    return {
        pressedOnes,
        text: () => text,
        execute: (shortcut: { keys: string[]; writing?: string }) =>
            execute(
                { group: "", title: "", ...shortcut },
                tui as unknown as TUI,
                editor as unknown as EditorComponent,
            ),
    };
}

test("pulsa la primera tecla del atajo", () => {
    const t = prepare("hola");
    t.execute({ keys: ["ctrl+l", "f2"] });
    assert.deepEqual(t.pressedOnes, ["\x1b[108;5u"]);
    assert.equal(t.text(), "hola");
});

test("los que empiezan el mensaje se teclean, o van delante del borrador", () => {
    const empty = prepare("");
    empty.execute({ keys: ["!!"], writing: "!!" });
    assert.deepEqual(empty.pressedOnes, ["!", "!"]);
    const withText = prepare("ls");
    withText.execute({ keys: ["!"], writing: "!" });
    assert.equal(withText.text(), "!ls");
    assert.deepEqual(withText.pressedOnes, []);
});
