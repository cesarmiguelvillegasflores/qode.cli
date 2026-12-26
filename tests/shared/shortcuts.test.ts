import assert from "node:assert/strict";
import { test } from "node:test";
import { KeybindingsManager } from "@earendil-works/pi-tui";
import type { KeybindingsConfig } from "@earendil-works/pi-tui";
import { THINKING_KEYS, releaseKeys } from "../../src/shared/shortcuts.ts";

const ACTION = "app.model.cycleForward";
const LEVEL = "app.thinking.cycle";
const ERASE = "tui.editor.deleteToLineEnd";

function keys(user: KeybindingsConfig = {}) {
    return new KeybindingsManager({ [ACTION]: { defaultKeys: "ctrl+p" }, [ERASE]: { defaultKeys: "ctrl+k" }, [LEVEL]: { defaultKeys: "shift+tab" } }, user);
}

test("quita ctrl+p del cambio de modelo y ctrl+k de borrar la línea", () => {
    const t = keys();
    releaseKeys(t);
    assert.deepEqual(t.getKeys(ACTION), []);
    assert.deepEqual(t.getKeys(ERASE), []);
});

test("cambia shift+tab por las teclas del razonamiento, una sola vez", () => {
    const t = keys();
    releaseKeys(t);
    releaseKeys(t);
    assert.deepEqual(t.getKeys(LEVEL), THINKING_KEYS);
    const ownOne = keys({ [LEVEL]: ["alt+t", "shift+tab"] } as KeybindingsConfig);
    releaseKeys(ownOne);
    assert.deepEqual(ownOne.getKeys(LEVEL), ["alt+t", ...THINKING_KEYS]);
});

test("conserva las otras teclas del usuario y sus demás ajustes", () => {
    const t = keys({ [ACTION]: ["ctrl+p", "alt+m"], "tui.input.submit": "enter" });
    releaseKeys(t);
    assert.deepEqual(t.getKeys(ACTION), ["alt+m"]);
    assert.equal(t.getUserBindings()["tui.input.submit"], "enter");
});

test("no toca una configuración sin esas teclas", () => {
    const user = { [ACTION]: "alt+m", [ERASE]: "alt+k", [LEVEL]: "alt+t" };
    const t = keys(user as KeybindingsConfig);
    releaseKeys(t);
    assert.deepEqual(t.getUserBindings(), user);
});
