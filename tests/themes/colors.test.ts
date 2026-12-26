import assert from "node:assert/strict";
import { test } from "node:test";
import { THEMES } from "../../src/extensions/themes/catalog.ts";
import {
    RESTORE_COLORS,
    colorChange,
    themeColors,
    readColors,
    canChangeColors,
    colorSequence,
} from "../../src/extensions/themes/colors.ts";

test("the text is colors.text and the background export.pageBg, direct or by variable", () => {
    assert.deepEqual(
        themeColors({ vars: { a: "b", b: "#112233" }, colors: { text: "#ABCDEF" }, export: { pageBg: "a" } }),
        { text: "#abcdef", background: "#112233" },
    );
    const text = "#abcdef";
    assert.equal(themeColors({ vars: { a: "a" }, colors: { text }, export: { pageBg: "a" } }), undefined);
    assert.equal(themeColors({ vars: { a: 236 }, colors: { text }, export: { pageBg: "a" } }), undefined);
    assert.equal(themeColors({ export: { pageBg: text } }), undefined);
    assert.equal(themeColors({}), undefined);
});

test("every qode theme has text and background", () => {
    const colors = readColors();
    assert.equal(colors.size, THEMES.length);
    assert.deepEqual(colors.get("qode-theme-light"), { text: "#1d2027", background: "#f5f2ea" });
});

const NORD = { text: "#d8dee9", background: "#2e3440" };
const DRACULA = { text: "#f8f8f2", background: "#282a36" };
const COLORS = new Map([
    ["nord", NORD],
    ["dracula", DRACULA],
]);

test("the sequences change and restore the text and the background together", () => {
    assert.equal(colorSequence(NORD), "\x1b]10;#d8dee9\x1b\\\x1b]11;#2e3440\x1b\\");
    assert.equal(RESTORE_COLORS, "\x1b]110\x1b\\\x1b]111\x1b\\");
});

test("sets a qode theme's colors and does not repeat them", () => {
    assert.deepEqual(colorChange(undefined, "nord", COLORS), {
        sequence: colorSequence(NORD),
        placedItems: NORD,
    });
    assert.equal(colorChange(NORD, "nord", COLORS), undefined);
    assert.equal(colorChange(NORD, "dracula", COLORS)?.sequence, colorSequence(DRACULA));
});

test("with another theme restores the colors only if qode had changed them", () => {
    for (const theme of ["system", "dark", "light", "mine", undefined]) {
        assert.equal(colorChange(undefined, theme, COLORS), undefined);
        assert.deepEqual(colorChange(NORD, theme, COLORS), {
            sequence: RESTORE_COLORS,
            placedItems: undefined,
        });
    }
});

test("only changes the colors if pi does not follow the terminal", () => {
    assert.equal(canChangeColors("nord", false), true);
    assert.equal(canChangeColors("mine", false), true);
    for (const setting of [undefined, "system", "catppuccin-latte/catppuccin-mocha"]) {
        assert.equal(canChangeColors(setting, false), false, String(setting));
        assert.equal(canChangeColors(setting, true), true, String(setting));
    }
});
