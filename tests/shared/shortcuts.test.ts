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

test("removes ctrl+p from model switching and ctrl+k from deleting the line", () => {
    const t = keys();
    releaseKeys(t);
    assert.deepEqual(t.getKeys(ACTION), []);
    assert.deepEqual(t.getKeys(ERASE), []);
});

test("changes shift+tab for the reasoning keys, only once", () => {
    const t = keys();
    releaseKeys(t);
    releaseKeys(t);
    assert.deepEqual(t.getKeys(LEVEL), THINKING_KEYS);
    const ownOne = keys({ [LEVEL]: ["alt+t", "shift+tab"] } as KeybindingsConfig);
    releaseKeys(ownOne);
    assert.deepEqual(ownOne.getKeys(LEVEL), ["alt+t", ...THINKING_KEYS]);
});

test("keeps the user's other keys and their other settings", () => {
    const t = keys({ [ACTION]: ["ctrl+p", "alt+m"], "tui.input.submit": "enter" });
    releaseKeys(t);
    assert.deepEqual(t.getKeys(ACTION), ["alt+m"]);
    assert.equal(t.getUserBindings()["tui.input.submit"], "enter");
});

test("does not touch a configuration without those keys", () => {
    const user = { [ACTION]: "alt+m", [ERASE]: "alt+k", [LEVEL]: "alt+t" };
    const t = keys(user as KeybindingsConfig);
    releaseKeys(t);
    assert.deepEqual(t.getUserBindings(), user);
});
