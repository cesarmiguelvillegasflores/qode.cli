import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { MINI_WIDTH, SPRITE } from "../../../src/shared/pet.ts";
import { octant } from "../../../src/shared/dots.ts";
import {
    FULL_SIZE,
    MINI_SIZE,
    drawSize,
    miniDrawing,
    silhouette,
} from "../../../src/shared/null/size.ts";

const drawing = (dots: boolean[][]) => dots.map((row) => row.map((filled) => (filled ? "#" : ".")).join(""));

test("entero tiene exactamente los píxeles del sprite", () => {
    assert.deepEqual(drawing(silhouette(FULL_SIZE)), SPRITE);
});

test("en miniatura tiene un punto por cada dos píxeles del sprite", () => {
    // Las filas del sprite que representa cada fila de puntos.
    const rows = [0, 2, 4, 6, 8, 10, 12, 14, 15, 17, 19, 21, 23];
    assert.deepEqual(
        drawing(silhouette(MINI_SIZE)),
        rows.map((row) => SPRITE[row]!.replace(/../g, (pair) => (pair.includes("#") ? "#" : "."))),
    );
});

test("la miniatura es la aprobada, en octantes donde se sabe que se dibujan y si no en braille", () => {
    const OCTANTS = [" ▟𜷤𜴧𜴧𜴱▙", " █▌𜵕 🯧▐", "𜴤█𜷤▄▄▄𜵯", "  𜺫𜺨 🮂 "];
    const BRAILLE = [" ⣼⣷⠤⠤⠼⣧", " ⣿⡇⡢ ⠰⢸", "⠳⣿⣷⣤⣤⣤⡾", "  ⠈⠁ ⠉ "];
    assert.deepEqual(miniDrawing({ TERM: "xterm-256color", KITTY_WINDOW_ID: "1" }), OCTANTS);
    assert.deepEqual(miniDrawing({ TERM: "foot" }), OCTANTS);
    assert.deepEqual(miniDrawing({ TERM: "xterm-256color" }), BRAILLE);
    assert.deepEqual(miniDrawing({}), BRAILLE);
    assert.ok([...OCTANTS, ...BRAILLE].every((line) => visibleWidth(line) === MINI_WIDTH));
});

test("en todos los tamaños conserva las proporciones, las orejas y los dos ojos", () => {
    for (let width = MINI_SIZE; width <= FULL_SIZE; width++) {
        const dots = silhouette(width);
        assert.ok(Math.abs(dots.length - (width * SPRITE.length) / FULL_SIZE) <= 0.5);
        // Dos orejas en la primera fila.
        assert.equal(drawing(dots)[0]!.match(/#+/g)!.length, 2, `${width}`);
        // Alguna fila corta la cabeza, los dos ojos y el otro lado de la cara.
        const withEyes = drawing(dots).filter((row) => (row.match(/#+/g) ?? []).length >= 4);
        assert.ok(withEyes.length >= 1, `sin ojos a ${width}`);
    }
});

test("se puede correr dentro de la celda sin perder puntos", () => {
    const filledOnes = silhouette(19).flat().filter(Boolean).length;
    const count = (lines: string[]) =>
        [...lines.join("")].reduce((sumValue, c) => {
            const bits = Array.from({ length: 256 }, (_, i) => i).find((i) => octant(i) === c)!;
            return sumValue + bits.toString(2).replaceAll("0", "").length;
        }, 0);
    for (const right of [0, 1]) {
        for (const down of [0, 1, 2, 3]) {
            const lines = drawSize(19, octant, right, down);
            assert.equal(count(lines), filledOnes);
            assert.equal(new Set(lines.map(visibleWidth)).size, 1);
        }
    }
});
