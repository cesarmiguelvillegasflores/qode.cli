import assert from "node:assert/strict";
import { test } from "node:test";
import { argumentsWithThemes } from "../../src/extensions/themes/arguments.ts";
import { PALETTES_FOLDER } from "../../src/extensions/themes/catalog.ts";

const THEMES = ["--theme", PALETTES_FOLDER];

test("adds the themes at the end of a normal session", () => {
    assert.deepEqual(argumentsWithThemes([]), THEMES);
    assert.deepEqual(argumentsWithThemes(["-p", "hello"]), ["-p", "hello", ...THEMES]);
});

test("puts them before --", () => {
    assert.deepEqual(argumentsWithThemes(["-c", "--", "x"]), ["-c", ...THEMES, "--", "x"]);
});

test("does not touch pi's subcommands", () => {
    for (const args of [
        ["install", "npm:something"],
        ["config"],
        ["auth", "login"],
        ["mcp", "list"],
        ["--agent-dir", "/tmp/a", "update"],
    ]) {
        assert.deepEqual(argumentsWithThemes(args), args);
    }
});

test("a subcommand after -- is a message", () => {
    assert.deepEqual(argumentsWithThemes(["--", "list"]), [...THEMES, "--", "list"]);
});
