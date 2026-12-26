import assert from "node:assert/strict";
import { test } from "node:test";
import { PET_WIDTH, PET, SPRITE } from "../../src/shared/pet.ts";

// Filas del sprite que representa cada media línea de texto. Casi todas son
// dos; los ojos usan tres medias líneas para conservar su forma.
const ROWS = [
    [0, 1], [2, 3], [4, 5], [6, 7], [8, 9], [10], [11, 12, 13],
    [14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24],
];

// Cada carácter son 2 × 2 cuartos; su posición aquí es la suma de los llenos:
// 1 y 2 arriba, 4 y 8 abajo.
const QUARTERS = " ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█";

test("la mascota conserva las proporciones del sprite", () => {
    assert.ok(PET.every((line) => line.length === PET_WIDTH));
    assert.equal(SPRITE[0]?.length, PET_WIDTH * 2);
    // Media línea mide lo mismo que dos píxeles: 26 frente a 25 de alto.
    assert.ok(Math.abs(ROWS.length * 2 - SPRITE.length) <= 1);
    assert.equal(PET.length, Math.ceil(ROWS.length / 2));
});

test("la mascota coincide con el sprite salvo en unos pocos píxeles", () => {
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
    assert.ok(distinct <= 4, `${distinct} píxeles distintos`);
});
