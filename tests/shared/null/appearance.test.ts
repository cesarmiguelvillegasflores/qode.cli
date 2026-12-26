import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { APPEARANCE_DURATION, drawAppearance } from "../../../src/shared/null/appearance.ts";
import { FULL_SIZE, drawSize } from "../../../src/shared/null/size.ts";
import { braille, octant } from "../../../src/shared/dots.ts";

const SCREEN = { rows: 30, columnCount: 100 };

test("on finishing it is null as is, in its place", () => {
    for (const stroke of [octant, braille]) {
        const { dot, lines } = drawAppearance({ row: 10, col: 20 }, APPEARANCE_DURATION, stroke, SCREEN);
        const whole = drawSize(FULL_SIZE, stroke);
        const row = 11 - dot.row;
        const col = 20 - dot.col;
        const width = FULL_SIZE / 2;
        assert.deepEqual(lines.slice(row, row + whole.length).map((l) => [...l].slice(col, col + width).join("")), whole);
        // And nothing else around.
        assert.equal(lines.join("").replaceAll(" ", "").length, whole.join("").replaceAll(" ", "").length);
    }
});

test("starts empty, fills up and does not leave by the corners", () => {
    const nothing = drawAppearance({ row: 5, col: 5 }, 0, braille, SCREEN);
    assert.equal(nothing.lines.join("").trim(), "");
    const counter = (ms: number) => drawAppearance({ row: 5, col: 8 }, ms, braille, SCREEN).lines.join("").replaceAll(" ", "").length;
    assert.ok(counter(300) > 0 && counter(300) < counter(APPEARANCE_DURATION));
    for (let ms = 0; ms <= APPEARANCE_DURATION; ms += 50) {
        const { dot, lines } = drawAppearance({ row: 0, col: 0 }, ms, octant, SCREEN);
        assert.ok(dot.row >= 0 && dot.col >= 0);
        assert.equal(new Set(lines.map(visibleWidth)).size, 1);
        const corner = drawAppearance({ row: 22, col: 86 }, ms, octant, SCREEN);
        assert.ok(corner.dot.row + corner.lines.length <= 30);
        assert.ok(corner.lines.every((line) => corner.dot.col + visibleWidth(line) <= 100));
    }
});
