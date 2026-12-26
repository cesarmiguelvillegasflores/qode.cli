import assert from "node:assert/strict";
import { test } from "node:test";
import { PET_WIDTH, PET, SPRITE } from "../../src/shared/pet.ts";

// Rows of the sprite that each half line of text represents. Almost all are two; the eyes use
// three half lines to keep their shape.
const ROWS = [
    [0, 1], [2, 3], [4, 5], [6, 7], [8, 9], [10], [11, 12, 13],
    [14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24],
];

// Each character is 2 × 2 quarters; its position here is the sum of the filled ones: 1 and 2
// above, 4 and 8 below.
const QUARTERS = " ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█";

test("the mascot keeps the sprite's proportions", () => {
    assert.ok(PET.every((line) => line.length === PET_WIDTH));
    assert.equal(SPRITE[0]?.length, PET_WIDTH * 2);
    // Half a line measures the same as two pixels: 26 against 25 in height.
    assert.ok(Math.abs(ROWS.length * 2 - SPRITE.length) <= 1);
    assert.equal(PET.length, Math.ceil(ROWS.length / 2));
});

test("the mascot matches the sprite except for a few pixels", () => {
    let distinct = 0;
    ROWS.forEach((rows, media) => {
        const line = PET[Math.floor(media / 2)] ?? "";
        for (const row of rows) {
            for (let x = 0; x < PET_WIDTH * 2; x++) {
                const quarters = QUARTERS.indexOf(line[Math.floor(x / 2)] ?? "");
                assert.notEqual(quarters, -1);
                const filled = (quarters & (1 << ((media % 2) * 2 + (x % 2)))) !== 0;
                if (filled !== (SPRITE[row]?.[x] === "#")) {
                    distinct++;
                }
            }
        }
    });
    assert.ok(distinct <= 4, `${distinct} different pixels`);
});
