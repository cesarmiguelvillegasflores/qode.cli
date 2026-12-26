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

test("se pone debajo de la zona y su marco, centrado con ella", () => {
    const zone = { id: "folder", row: 0, col: 8, width: 20, height: 1 };
    assert.deepEqual(locate(zone, false, BLOCK, SCREEN), { row: 2, col: 0 });
    const middle = { id: "x", row: 10, col: 50, width: 10, height: 1 };
    const { row, col } = locate(middle, false, BLOCK, SCREEN);
    assert.equal(row, 12);
    assert.ok(Math.abs(col + BLOCK.width / 2 - 55) <= 0.5);
});

test("si no cabe debajo, va encima; y nunca sale de la pantalla", () => {
    const editor = { id: "editor", row: 30, col: 0, width: 110, height: 3, border: "inside" as const };
    assert.deepEqual(locate(editor, false, BLOCK, SCREEN), { row: 30 - BLOCK.height, col: Math.round(55 - BLOCK.width / 2) });
    const right = { id: "model", row: 0, col: 100, width: 10, height: 1 };
    assert.equal(locate(right, false, BLOCK, SCREEN).col, SCREEN.columnCount - BLOCK.width);
    const huge = { width: 200, height: 50 };
    assert.deepEqual(locate(right, false, huge, SCREEN), { row: 0, col: 0 });
});

test("al posarse queda sobre la zona; sin zona, en el centro", () => {
    const mascot = { id: "mascot", row: 10, col: 29, width: PET_WIDTH, height: PET.length };
    assert.deepEqual(locate(mascot, true, BLOCK, SCREEN), { row: 9, col: 29 });
    assert.deepEqual(locate(undefined, false, BLOCK, SCREEN), {
        row: Math.floor((34 - BLOCK.height) / 2),
        col: Math.floor((110 - BLOCK.width) / 2),
    });
});

test("viaja frenando al llegar", () => {
    const from = { row: 0, col: 0 };
    const upTo = { row: 10, col: 100 };
    assert.deepEqual(interpolate(from, upTo, 0), from);
    assert.deepEqual(interpolate(from, upTo, 1), upTo);
    assert.deepEqual(interpolate(from, upTo, 2), upTo);
    const halfPoint = interpolate(from, upTo, 0.5);
    assert.ok(halfPoint.col > 50, "a mitad de tiempo ya pasó la mitad del camino");
});

test("flota una fila sin deformarse", () => {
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

test("debajo de un ancla va siempre debajo, sin margen de marco", () => {
    const shortcuts = { id: "shortcut:commands", row: 19, col: 40, width: 10, height: 1 };
    assert.equal(locate(shortcuts, false, BLOCK, SCREEN, true).row, 20);
    // Aunque no quepa entero: antes tapa lo de abajo que el ancla.
    const below = { ...shortcuts, row: 30 };
    assert.equal(locate(below, false, BLOCK, SCREEN, true).row, SCREEN.rows - BLOCK.height);
});

test("al ir a la miniatura encoge poco a poco, sin saltos ni al salir ni al llegar", () => {
    const card = poseAt({ id: "mascot", row: 10, col: 20, width: PET_WIDTH, height: PET.length }, SCREEN);
    const mini = poseAt({ id: "null", row: 29, col: 1, width: 7, height: 4 }, SCREEN);
    assert.equal(card.size, FULL_SIZE);
    assert.equal(mini.size, MINI_SIZE);
    // Sale con el dibujo de siempre y llega justo sobre la miniatura.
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
            // Nunca más de un punto por fotograma, ni al revés.
            assert.ok(change >= 0 && change < 1, `${ms} ms`);
            before = pose;
        }
        assert.deepEqual(before, upTo);
    }
});

test("en camino se coloca por puntos, no por celdas", () => {
    const pose = { row: 4.25, col: 3.5, size: 20 };
    assert.deepEqual(drawPose(pose, 0, octant), {
        dot: { row: 5, col: 3 },
        lines: drawSize(20, octant, 1, 1),
    });
    // Si estaba arriba al flotar, sale de ahí.
    assert.equal(drawPose(pose, 1, octant).dot.row, 4);
});
