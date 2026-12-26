import assert from "node:assert/strict";
import { test } from "node:test";
import { formatCost, formatTime, formatTokens } from "../../src/shared/format.ts";

test("the cost takes more decimals when it is small", () => {
    assert.deepEqual([0, 1.23456, 12.5].map(formatCost), ["$0.000", "$1.235", "$12.50"]);
});

test("the time is shortened and rounded up to the minute", () => {
    assert.deepEqual(
        [30_000, 45 * 60_000, 2 * 3_600_000 + 5 * 60_000, 3 * 86_400_000 + 4 * 3_600_000].map(formatTime),
        ["1m", "45m", "2h05m", "3d4h"],
    );
});

test("the tokens are written in thousands or millions", () => {
    assert.deepEqual(
        [0, 999, 1000, 9_340, 9_990, 182_400, 999_600, 1_240_000].map(formatTokens),
        ["0", "999", "1k", "9.3k", "10k", "182k", "1M", "1.2M"],
    );
});
