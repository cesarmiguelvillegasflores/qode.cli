import assert from "node:assert/strict";
import { test } from "node:test";
import { frame } from "../../../src/shared/null/parts.ts";
import type { Piece } from "../../../src/shared/null/parts.ts";

// Dibuja las piezas en una pantalla de texto para comparar el resultado.
function screen(pieces: Piece[], rows: number, columnCount: number) {
    const cells = Array.from({ length: rows }, () => Array<string>(columnCount).fill("."));
    for (const { row, col, lines } of pieces) {
        lines.forEach((line, i) =>
            Array.from(line).forEach((c, j) => {
                assert.ok(row + i < rows && col + j < columnCount, "se sale de la pantalla");
                cells[row + i]![col + j] = c;
            }),
        );
    }
    return cells.map((row) => row.join(""));
}

test("rodea la zona con un borde redondeado", () => {
    const zone = { id: "z", row: 1, col: 2, width: 3, height: 2 };
    assert.deepEqual(screen(frame(zone, 5, 8), 5, 8), [
        ".╭───╮..",
        ".│...│..",
        ".│...│..",
        ".╰───╯..",
        "........",
    ]);
});

test("en la fila 0 queda como un bolsillo abierto arriba", () => {
    const zone = { id: "qode", row: 0, col: 1, width: 4, height: 1 };
    assert.deepEqual(screen(frame(zone, 3, 8), 3, 8), [
        "│....│..",
        "╰────╯..",
        "........",
    ]);
});

test("recorta lo que cae fuera de la pantalla", () => {
    const zone = { id: "z", row: 0, col: 3, width: 5, height: 1 };
    assert.deepEqual(screen(frame(zone, 2, 8), 2, 8), [
        "..│.....",
        "..╰─────",
    ]);
    assert.deepEqual(frame({ id: "z", row: 9, col: 0, width: 3, height: 1 }, 5, 8), []);
});

test("«dentro» pone solo esquinas y lados sobre el contorno", () => {
    const zone = { id: "editor", row: 1, col: 0, width: 6, height: 3, border: "inside" as const };
    assert.deepEqual(screen(frame(zone, 5, 6), 5, 6), [
        "......",
        "╭....╮",
        "│....│",
        "╰....╯",
        "......",
    ]);
});

test("con flechas solo señala los lados de la fila, sin tapar las de alrededor", () => {
    const pieces = frame({ id: "command:x", row: 5, col: 10, width: 20, height: 1, border: "arrows" }, 40, 100);
    assert.deepEqual(pieces, [
        { row: 5, col: 9, lines: ["▶"] },
        { row: 5, col: 30, lines: ["◀"] },
    ]);
});
