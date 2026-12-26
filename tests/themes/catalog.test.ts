import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import {
    PALETTES_FOLDER,
    THEMES,
    sortThemes,
    titleOf,
} from "../../src/extensions/themes/catalog.ts";

test("el catálogo tiene exactamente los temas de paletas/", () => {
    const files = readdirSync(PALETTES_FOLDER)
        .filter((a) => a.endsWith(".json"))
        .map((a) => a.slice(0, -".json".length))
        .sort();
    assert.deepEqual(THEMES.map(({ name }) => name).sort(), files);
});

test("ordena system primero, luego los de qode y al final el resto", () => {
    assert.deepEqual(
        sortThemes(["mio", "light", "nord", "dark", "system", "catppuccin-mocha", "qode-theme-light", "qode-theme-dark"]),
        ["system", "qode-theme-dark", "qode-theme-light", "catppuccin-mocha", "nord", "dark", "light", "mio"],
    );
});

test("omite los temas que Pi no tiene cargados", () => {
    assert.deepEqual(sortThemes(["dracula"]), ["dracula"]);
});

test("da un título a cada tema", () => {
    assert.equal(titleOf("catppuccin-frappe"), "Catppuccin Frappé");
    assert.equal(titleOf("system"), "System (terminal colors)");
    assert.equal(titleOf("mio"), "mio");
});
