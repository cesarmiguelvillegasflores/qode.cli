import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { scrollX, reserveLeft } from "../../src/shared/side.ts";

afterEach(() => reserveLeft(0));

test("without a reserve the panels stay centered", () => {
    assert.equal(scrollX(66, 110), 0);
});

test("with a reserve they move just enough, without going off the right", () => {
    reserveLeft(40);
    // 67 fit on the left: it does not move.
    assert.equal(scrollX(66, 200), 0);
    // 22 fit and 18 are missing.
    assert.equal(scrollX(66, 110), 18);
    // It can only move up to the edge.
    assert.equal(scrollX(102, 110), 4);
    assert.equal(scrollX(110, 110), 0);
});
