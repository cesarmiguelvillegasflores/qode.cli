import assert from "node:assert/strict";
import { test } from "node:test";
import { toHalves } from "../../src/extensions/startup/pixels.ts";

test("turns each pair of rows into a line of half blocks", () => {
    assert.deepEqual(toHalves(["#.#.", "##.."]), ["█▄▀ "]);
    // A lone row at the end takes the top half.
    assert.deepEqual(toHalves(["#.", ".#", "##"]), ["▀▄", "▀▀"]);
    // Short rows are completed with empty.
    assert.deepEqual(toHalves(["#", "##"]), ["█▄"]);
    assert.deepEqual(toHalves([]), []);
});
