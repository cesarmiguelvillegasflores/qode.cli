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

test("el texto es colors.text y el fondo export.pageBg, directos o por variable", () => {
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

test("cada tema de qode tiene texto y fondo", () => {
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

test("las secuencias cambian y restauran el texto y el fondo juntos", () => {
    assert.equal(colorSequence(NORD), "\x1b]10;#d8dee9\x1b\\\x1b]11;#2e3440\x1b\\");
    assert.equal(RESTORE_COLORS, "\x1b]110\x1b\\\x1b]111\x1b\\");
});

test("pone los colores de un tema de qode y no los repite", () => {
    assert.deepEqual(colorChange(undefined, "nord", COLORS), {
        sequence: colorSequence(NORD),
        placedItems: NORD,
    });
    assert.equal(colorChange(NORD, "nord", COLORS), undefined);
    assert.equal(colorChange(NORD, "dracula", COLORS)?.sequence, colorSequence(DRACULA));
});

test("con otro tema restaura los colores solo si qode los había cambiado", () => {
    for (const theme of ["system", "dark", "light", "mio", undefined]) {
        assert.equal(colorChange(undefined, theme, COLORS), undefined);
        assert.deepEqual(colorChange(NORD, theme, COLORS), {
            sequence: RESTORE_COLORS,
            placedItems: undefined,
        });
    }
});

test("solo cambia los colores si Pi no sigue a la terminal", () => {
    assert.equal(canChangeColors("nord", false), true);
    assert.equal(canChangeColors("mio", false), true);
    for (const setting of [undefined, "system", "catppuccin-latte/catppuccin-mocha"]) {
        assert.equal(canChangeColors(setting, false), false, String(setting));
        assert.equal(canChangeColors(setting, true), true, String(setting));
    }
});
