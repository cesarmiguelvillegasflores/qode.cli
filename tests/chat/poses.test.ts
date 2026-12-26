import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { ACTIVITIES } from "../../src/shared/activity.ts";
import type { Activity } from "../../src/shared/activity.ts";
import { MINI_SIZE, silhouette } from "../../src/shared/null/size.ts";
import { MINI_WIDTH } from "../../src/shared/pet.ts";
import { braille, octant } from "../../src/shared/dots.ts";
import { OBJECT_WIDTH, drawPose, frameOf, paintPose } from "../../src/extensions/chat/poses.ts";

const plain = (text: string) => text;
// A moment of each frame, during a long loop.
const moments = Array.from({ length: 60 }, (_, i) => i * 50);
const drawing = (activity: Activity, ms: number) =>
    drawPose(activity, ms).map((row) =>
        row.map((dot) => (dot === "null" ? "#" : dot === "obj" ? "O" : ".")).join(""),
    );

test("all take null's four rows and its width plus the object's", () => {
    for (const activity of ACTIVITIES) {
        for (const ms of moments) {
            const canvas = drawPose(activity, ms);
            assert.equal(canvas.length, 16);
            assert.ok(canvas.every((row) => row.length === (MINI_WIDTH + OBJECT_WIDTH) * 2), activity);
            for (const stroke of [octant, braille]) {
                for (let columnCount = MINI_WIDTH; columnCount <= MINI_WIDTH + OBJECT_WIDTH; columnCount++) {
                    const rows = paintPose(canvas, columnCount, stroke, plain, plain);
                    assert.ok(rows.length === 4 && rows.every((row) => visibleWidth(row) === columnCount));
                }
            }
        }
        assert.ok(new Set(moments.map((ms) => frameOf(activity, ms))).size > 1, `${activity} does not move`);
    }
});

// How much null moved, whole: the ears tell, which nothing covers or changes.
const mini = silhouette(MINI_SIZE);
function shifted(rows: string[]) {
    const dy = rows.findIndex((row) => row.slice(0, 14).includes("#"));
    const dx = rows[dy]!.indexOf("#") - mini[0]!.indexOf(true);
    return { dx, dy };
}

test("null moves in all of them, one dot at most and without deforming", () => {
    for (const activity of ACTIVITIES) {
        const spots = new Set<string>();
        for (const ms of moments) {
            const rows = drawing(activity, ms);
            const { dx, dy } = shifted(rows);
            spots.add(`${dx},${dy}`);
            assert.ok(dx >= 0 && dx <= 1 && dy >= 0 && dy <= 1, `${activity} ${dx},${dy}`);
            // The ears, the head and the sides of the face. Past its last column the arm may
            // start.
            for (let y = 0; y < 11; y++) {
                for (let x = 0; x < MINI_SIZE; x++) {
                    const face = x >= 6 && x < 12 && y >= 4 && y < 9;
                    if (!face) {
                        assert.equal(rows[y + dy]![x + dx] === "#", mini[y]![x], `${activity} ${ms} ${x},${y}`);
                    }
                }
            }
        }
        assert.ok(spots.size > 1, `${activity}: null does not move`);
    }
});

test("the eyes keep their shape wherever they look", () => {
    const eyes = (rows: string[], dx = 0, dy = 0) =>
        rows
            .slice(4 + dy, 9 + dy)
            .map((row) => row.slice(6 + dx, 12 + dx))
            .filter((row) => row.includes("#"));
    const normalOnes = eyes(mini.map((row) => row.map((p) => (p ? "#" : ".")).join("")));
    assert.equal(normalOnes.length, 3);
    for (const activity of ["thinking", "exploring", "building", "running"] as const) {
        for (const ms of moments) {
            const rows = drawing(activity, ms);
            const { dx, dy } = shifted(rows);
            assert.deepEqual(eyes(rows, dx, dy), normalOnes, `${activity} ${ms}`);
        }
    }
});

test("no piece leaves the place and null does not step on the keyboard", () => {
    for (const ms of moments) {
        const rows = drawing("running", ms);
        assert.equal(rows[15]!.slice(8, 25), "O".repeat(17));
        // The foot presses a key or is raised.
        assert.match(rows[13]!, /^\.+(##\.+)?$/);
    }
});

test("each part goes in its color, and a shared cell in that of whoever fills it most", () => {
    const row = paintPose(
        [
            ["null", undefined, "obj", undefined, "null", "obj"],
            [undefined, undefined, undefined, undefined, "obj", undefined],
            ...Array.from({ length: 14 }, () => Array<undefined>(6).fill(undefined)),
        ],
        3,
        braille,
        () => "n",
        () => "o",
    )[0];
    assert.equal(row, "noo");
});
