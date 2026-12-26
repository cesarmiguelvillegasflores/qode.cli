import assert from "node:assert/strict";
import { test } from "node:test";
import { objectFits, withNull, indentFor } from "../../src/extensions/chat/zone.ts";

const DRAWING = ["AAAAAAA", "BBBBBBB", "CCCCCCC"];

test("a narrow terminal does not lose columns", () => {
    assert.equal(indentFor(54), 0);
    assert.equal(indentFor(55), 10);
    assert.equal(indentFor(54, 6), 0);
    // With the object, the chat is left with the same columns.
    assert.equal(objectFits(60), false);
    assert.equal(objectFits(61), true);
    assert.equal(indentFor(61, 6), 16);
});

test("shifts all the lines the same and puts null beside its own", () => {
    assert.deepEqual(withNull(["1", "2", "3", "4"], DRAWING, 1, 10), [
        "          1",
        " AAAAAAA  2",
        " BBBBBBB  3",
        " CCCCCCC  4",
    ]);
});

test("without null leaves the gap, and does not break if it starts earlier", () => {
    assert.deepEqual(withNull(["1"], [], 0, 10), ["          1"]);
    assert.deepEqual(withNull(["1", "2"], DRAWING, -2, 10), [" CCCCCCC  1", "          2"]);
});
