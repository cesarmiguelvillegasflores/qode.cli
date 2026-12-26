import assert from "node:assert/strict";
import { test } from "node:test";
import { isHelpKey } from "../../src/extensions/help/key.ts";

const KITTY = "\x1b[104;5u";

test("ctrl+h with the kitty protocol always opens the help", () => {
    assert.equal(isHelpKey(KITTY, false, {}), true);
    assert.equal(isHelpKey(KITTY, true, { WT_SESSION: "1" }), true);
});

test("the 0x08 of old terminals only opens with the field empty", () => {
    assert.equal(isHelpKey("\x08", true, {}), true);
    assert.equal(isHelpKey("\x08", false, {}), false);
    // On Windows Terminal it is Ctrl+Backspace.
    assert.equal(isHelpKey("\x08", true, { WT_SESSION: "1" }), false);
});

test("backspace and other keys are not the help", () => {
    assert.equal(isHelpKey("\x7f", true, {}), false);
    assert.equal(isHelpKey("h", true, {}), false);
    assert.equal(isHelpKey("\x10", true, {}), false);
});
