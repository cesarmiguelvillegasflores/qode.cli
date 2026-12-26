import assert from "node:assert/strict";
import { test } from "node:test";
import { LETTERS, LOGO } from "../../src/extensions/startup/logo.ts";

test("las letras forman un rectángulo de píxeles", () => {
    assert.equal(LETTERS.length, 16);
    assert.ok(LETTERS.every((row) => row.length === LETTERS[0]?.length));
    assert.ok(LETTERS.every((row) => /^[#.]+$/.test(row)));
});

test("el logo dice qode.cli", () => {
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
