import assert from "node:assert/strict";
import { test } from "node:test";
import { PET_WIDTH, PET } from "../../../src/shared/pet.ts";
import { octant } from "../../../src/shared/dots.ts";
import { FULL_SIZE, MINI_SIZE, drawSize } from "../../../src/shared/null/size.ts";
import {
    MASCOT_HEIGHT,
    CHANGE_DURATION,
    FLOAT_PERIOD,
    drawPose,
    onTheWay,
    floating,
    interpolate,
    mascotLines,
    blockMeasure,
    poseAt,
    locate,
} from "../../../src/shared/null/motion.ts";

const SCREEN = { rows: 34, columnCount: 110 };
const BLOCK = blockMeasure({ width: 40, height: 7 });

test("stands below the zone and its frame, centered with it", () => {
    const zone = { id: "folder", row: 0, col: 8, width: 20, height: 1 };
    assert.deepEqual(locate(zone, false, BLOCK, SCREEN), { row: 2, col: 0 });
    const middle = { id: "x", row: 10, col: 50, width: 10, height: 1 };
    const { row, col } = locate(middle, false, BLOCK, SCREEN);
    assert.equal(row, 12);
    assert.ok(Math.abs(col + BLOCK.width / 2 - 55) <= 0.5);
});

test("if it does not fit below, goes above; and never leaves the screen", () => {
    const editor = { id: "editor", row: 30, col: 0, width: 110, height: 3, border: "inside" as const };
    assert.deepEqual(locate(editor, false, BLOCK, SCREEN), { row: 30 - BLOCK.height, col: Math.round(55 - BLOCK.width / 2) });
    const right = { id: "model", row: 0, col: 100, width: 10, height: 1 };
    assert.equal(locate(right, false, BLOCK, SCREEN).col, SCREEN.columnCount - BLOCK.width);
    const huge = { width: 200, height: 50 };
    assert.deepEqual(locate(right, false, huge, SCREEN), { row: 0, col: 0 });
});

test("on perching ends up over the zone; without a zone, in the center", () => {
    const mascot = { id: "mascot", row: 10, col: 29, width: PET_WIDTH, height: PET.length };
    assert.deepEqual(locate(mascot, true, BLOCK, SCREEN), { row: 9, col: 29 });
    assert.deepEqual(locate(undefined, false, BLOCK, SCREEN), {
        row: Math.floor((34 - BLOCK.height) / 2),
        col: Math.floor((110 - BLOCK.width) / 2),
    });
});

test("travels slowing on arrival", () => {
    const from = { row: 0, col: 0 };
    const upTo = { row: 10, col: 100 };
    assert.deepEqual(interpolate(from, upTo, 0), from);
    assert.deepEqual(interpolate(from, upTo, 1), upTo);
    assert.deepEqual(interpolate(from, upTo, 2), upTo);
    const halfPoint = interpolate(from, upTo, 0.5);
    assert.ok(halfPoint.col > 50, "halfway through the time it has passed half the way");
});

test("floats a row without deforming", () => {
    assert.equal(floating(0), 0);
    assert.equal(floating(FLOAT_PERIOD * 0.75), 1);
    assert.equal(floating(FLOAT_PERIOD), 0);
    for (const lift of [0, 1] as const) {
        const lines = mascotLines(lift);
        assert.equal(lines.length, MASCOT_HEIGHT);
        const drawing = lines.map((l) => l.slice(0, PET_WIDTH));
        assert.deepEqual(drawing.slice(lift ? 0 : 1, lift ? -1 : undefined), PET);
        assert.equal(new Set(lines.map((l) => l.length)).size, 1);
    }
});

test("below an anchor it always goes below, without a frame margin", () => {
    const shortcuts = { id: "shortcut:commands", row: 19, col: 40, width: 10, height: 1 };
    assert.equal(locate(shortcuts, false, BLOCK, SCREEN, true).row, 20);
    // Even if it does not fit whole: better to cover what is below than the anchor.
    const below = { ...shortcuts, row: 30 };
    assert.equal(locate(below, false, BLOCK, SCREEN, true).row, SCREEN.rows - BLOCK.height);
});

test("going to the miniature shrinks little by little, without jumps on leaving or arriving", () => {
    const card = poseAt({ id: "mascot", row: 10, col: 20, width: PET_WIDTH, height: PET.length }, SCREEN);
    const mini = poseAt({ id: "null", row: 29, col: 1, width: 7, height: 4 }, SCREEN);
    assert.equal(card.size, FULL_SIZE);
    assert.equal(mini.size, MINI_SIZE);
    // Leaves with the usual drawing and arrives right over the miniature.
    assert.deepEqual(drawPose(onTheWay(card, mini, 0), 0, octant), {
        dot: { row: 9, col: 20 },
        lines: mascotLines(0),
    });
    assert.deepEqual(drawPose(onTheWay(card, mini, CHANGE_DURATION), 0, octant), {
        dot: { row: 29, col: 1 },
        lines: drawSize(MINI_SIZE, octant),
    });
    for (const [from, upTo] of [[card, mini], [mini, card]] as const) {
        const sign = Math.sign(upTo.size - from.size);
        let before = from;
        for (let ms = 16; ms <= CHANGE_DURATION + 16; ms += 16) {
            const pose = onTheWay(from, upTo, ms);
            const change = (pose.size - before.size) * sign;
            // Never more than one dot per frame, nor backwards.
            assert.ok(change >= 0 && change < 1, `${ms} ms`);
            before = pose;
        }
        assert.deepEqual(before, upTo);
    }
});

test("on the way it is placed by dots, not by cells", () => {
    const pose = { row: 4.25, col: 3.5, size: 20 };
    assert.deepEqual(drawPose(pose, 0, octant), {
        dot: { row: 5, col: 3 },
        lines: drawSize(20, octant, 1, 1),
    });
    // If it was up while floating, it leaves from there.
    assert.equal(drawPose(pose, 1, octant).dot.row, 4);
});
