import assert from "node:assert/strict";
import { test } from "node:test";
import { argumentsWithThemes } from "../../src/extensions/themes/arguments.ts";
import { PALETTES_FOLDER } from "../../src/extensions/themes/catalog.ts";

const THEMES = ["--theme", PALETTES_FOLDER];

test("añade los temas al final de una sesión normal", () => {
    assert.deepEqual(argumentsWithThemes([]), THEMES);
    assert.deepEqual(argumentsWithThemes(["-p", "hola"]), ["-p", "hola", ...THEMES]);
});

test("los pone antes de --", () => {
    assert.deepEqual(argumentsWithThemes(["-c", "--", "x"]), ["-c", ...THEMES, "--", "x"]);
});

test("no toca los subcomandos de Pi", () => {
    for (const args of [
        ["install", "npm:algo"],
        ["config"],
        ["auth", "login"],
        ["mcp", "list"],
        ["--agent-dir", "/tmp/a", "update"],
    ]) {
        assert.deepEqual(argumentsWithThemes(args), args);
    }
});

test("un subcomando después de -- es un mensaje", () => {
    assert.deepEqual(argumentsWithThemes(["--", "list"]), [...THEMES, "--", "list"]);
});
