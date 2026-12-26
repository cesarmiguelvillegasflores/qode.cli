import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { reasoning } from "../../src/extensions/reasoning/index.ts";

const UP = "\x1b[1;2A";
const DOWN = "\x1b[1;2B";

function prepare(model: object | undefined, mode = "tui") {
    let start: Function = () => {};
    let key: Function | undefined;
    let level = "medium";
    const notices: string[] = [];
    const editor = { actionHandlers: new Map(), getText: () => "", setText() {}, onSubmit() {} };
    const status = { focus: editor as unknown };
    const tui = { getFocusedComponent: () => status.focus };
    reasoning({
        on: (_event: string, f: Function) => (start = f),
        getThinkingLevel: () => level,
        setThinkingLevel: (added: string) => (level = added),
    } as unknown as ExtensionAPI);
    start({}, {
        mode,
        model: model,
        ui: {
            notify: (text: string) => notices.push(text),
            onTerminalInput: (f: Function) => (key = f),
            custom: (create: Function) => void create(tui, {}, undefined, () => {}),
        },
    });
    return { status, notices, level: () => level, press: (d: string) => key?.(d), listener: () => key !== undefined };
}

test("shift+↑ raises the level and shift+↓ lowers it; the other keys go on their way", () => {
    const t = prepare({ id: "m", reasoning: true });
    assert.deepEqual(t.press(UP), { consume: true });
    assert.equal(t.level(), "high");
    assert.deepEqual(t.press(DOWN), { consume: true });
    assert.deepEqual(t.press(DOWN), { consume: true });
    assert.equal(t.level(), "low");
    // ↑, ↓, ctrl+shift+↑, shift+tab and shift+↑ on releasing it.
    for (const another of ["\x1b[A", "\x1b[B", "\x1b[1;6A", "\x1b[Z", "\x1b[1;2:3A"]) {
        assert.equal(t.press(another), undefined);
    }
    assert.equal(t.level(), "low");
    assert.deepEqual(t.notices, []);
});

test("says why it does not change if the model does not reason or there is no model", () => {
    const fixed = prepare({ id: "simple", reasoning: false });
    assert.deepEqual(fixed.press(UP), { consume: true });
    assert.match(fixed.notices[0]!, /^simple doesn't let you choose/);
    assert.equal(fixed.level(), "medium");
    const without = prepare(undefined);
    without.press(DOWN);
    assert.match(without.notices[0]!, /\/login/);
});

test("does nothing with a menu in front nor outside the interface", () => {
    const t = prepare({ id: "m", reasoning: true });
    t.status.focus = { render: () => [] };
    assert.equal(t.press(UP), undefined);
    assert.equal(t.level(), "medium");
    assert.equal(prepare({ id: "m", reasoning: true }, "print").listener(), false);
});
