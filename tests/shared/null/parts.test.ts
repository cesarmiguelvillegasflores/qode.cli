import assert from "node:assert/strict";
import { test } from "node:test";
import { frame } from "../../../src/shared/null/parts.ts";
import type { Piece } from "../../../src/shared/null/parts.ts";

// Draws the pieces on a text screen to compare the result.
function screen(pieces: Piece[], rows: number, columnCount: number) {
    const cells = Array.from({ length: rows }, () => Array<string>(columnCount).fill("."));
    for (const { row, col, lines } of pieces) {
        lines.forEach((line, i) =>
            Array.from(line).forEach((c, j) => {
                assert.ok(row + i < rows && col + j < columnCount, "goes off the screen");
                cells[row + i]![col + j] = c;
            }),
        );
    }
    return cells.map((row) => row.join(""));
}

test("surrounds the zone with a rounded border", () => {
    const zone = { id: "z", row: 1, col: 2, width: 3, height: 2 };
    assert.deepEqual(screen(frame(zone, 5, 8), 5, 8), [
        ".╭───╮..",
        ".│...│..",
        ".│...│..",
        ".╰───╯..",
        "........",
    ]);
});

test("on row 0 it stays as a pocket open at the top", () => {
    const zone = { id: "qode", row: 0, col: 1, width: 4, height: 1 };
    assert.deepEqual(screen(frame(zone, 3, 8), 3, 8), [
        "│....│..",
        "╰────╯..",
        "........",
    ]);
});

test("trims what falls outside the screen", () => {
    const zone = { id: "z", row: 0, col: 3, width: 5, height: 1 };
    assert.deepEqual(screen(frame(zone, 2, 8), 2, 8), [
        "..│.....",
        "..╰─────",
    ]);
    assert.deepEqual(frame({ id: "z", row: 9, col: 0, width: 3, height: 1 }, 5, 8), []);
});

test("\"inside\" puts only corners and sides on the outline", () => {
    const zone = { id: "editor", row: 1, col: 0, width: 6, height: 3, border: "inside" as const };
    assert.deepEqual(screen(frame(zone, 5, 6), 5, 6), [
        "......",
        "╭....╮",
        "│....│",
        "╰....╯",
        "......",
    ]);
});

test("with arrows only points at the sides of the row, without covering those around", () => {
    const pieces = frame({ id: "command:x", row: 5, col: 10, width: 20, height: 1, border: "arrows" }, 40, 100);
    assert.deepEqual(pieces, [
        { row: 5, col: 9, lines: ["▶"] },
        { row: 5, col: 30, lines: ["◀"] },
    ]);
});
