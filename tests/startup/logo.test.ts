import assert from "node:assert/strict";
import { test } from "node:test";
import { LETTERS, LOGO } from "../../src/extensions/startup/logo.ts";

test("the letters form a rectangle of pixels", () => {
    assert.equal(LETTERS.length, 16);
    assert.ok(LETTERS.every((row) => row.length === LETTERS[0]?.length));
    assert.ok(LETTERS.every((row) => /^[#.]+$/.test(row)));
});

test("the logo says qode.cli", () => {
    assert.deepEqual(LOGO, [
        "                          ██                        ██  ██",
        "                          ██                        ██    ",
        "▄███████  ▄██████▄  ▄███████  ▄██████▄    ▄███████  ██  ██",
        "██    ██  ██    ██  ██    ██  ██▄▄▄▄██    ██        ██  ██",
        "██    ██  ██    ██  ██    ██  ██▀▀▀▀▀▀    ██        ██  ██",
        "▀███████  ▀██████▀  ▀███████  ▀██████▀ ██ ▀███████  ██  ██",
        "      ██                                                  ",
        "      ██                                                  ",
    ]);
});
