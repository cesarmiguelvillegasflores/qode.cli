import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import {
    PALETTES_FOLDER,
    THEMES,
    sortThemes,
    titleOf,
} from "../../src/extensions/themes/catalog.ts";

test("the catalog has exactly the themes of palettes/", () => {
    const files = readdirSync(PALETTES_FOLDER)
        .filter((a) => a.endsWith(".json"))
        .map((a) => a.slice(0, -".json".length))
        .sort();
    assert.deepEqual(THEMES.map(({ name }) => name).sort(), files);
});

test("sorts system first, then qode's and at the end the rest", () => {
    assert.deepEqual(
        sortThemes(["mine", "light", "nord", "dark", "system", "catppuccin-mocha", "qode-theme-light", "qode-theme-dark"]),
        ["system", "qode-theme-dark", "qode-theme-light", "catppuccin-mocha", "nord", "dark", "light", "mine"],
    );
});

test("leaves out the themes pi has not loaded", () => {
    assert.deepEqual(sortThemes(["dracula"]), ["dracula"]);
});

test("gives each theme a title", () => {
    assert.equal(titleOf("catppuccin-frappe"), "Catppuccin Frappé");
    assert.equal(titleOf("system"), "System (terminal colors)");
    assert.equal(titleOf("mine"), "mine");
});
