import assert from "node:assert/strict";
import { test } from "node:test";
import { ANCHO_PET, PET } from "../../src/extensiones/inicio/pet.ts";

// Silueta de qode-pet.ase, sin márgenes: # es cuerpo u ojos y . es fondo o cara.
const SPRITE = [
    "......####............####..",
    "......####............####..",
    "......######..........####..",
    "......######..........####..",
    "....########################",
    "....########################",
    "....#######..............###",
    "....#######..............###",
    "....######................##",
    "....######................##",
    "....######..##........##..##",
    "....######...##.......##..##",
    "....######....##......##..##",
    "....######...##.......##..##",
    "....######..##............##",
    "##..######................##",
    "##..######................##",
    "###########..............###",
    "###########..............###",
    "..##########################",
    "..##########################",
    "....######################..",
    "....######################..",
    "..........####......####....",
    "..........####......####....",
];

// Filas del sprite que representa cada media línea de texto. Casi todas son
// dos; los ojos usan tres medias líneas para conservar su forma.
const FILAS = [
    [0, 1], [2, 3], [4, 5], [6, 7], [8, 9], [10], [11, 12, 13],
    [14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24],
];

// Cada carácter son 2 × 2 cuartos; su posición aquí es la suma de los llenos:
// 1 y 2 arriba, 4 y 8 abajo.
const CUARTOS = " ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█";

test("la mascota conserva las proporciones del sprite", () => {
    assert.ok(PET.every((linea) => linea.length === ANCHO_PET));
    assert.equal(SPRITE[0]?.length, ANCHO_PET * 2);
    // Media línea mide lo mismo que dos píxeles: 26 frente a 25 de alto.
    assert.ok(Math.abs(FILAS.length * 2 - SPRITE.length) <= 1);
    assert.equal(PET.length, Math.ceil(FILAS.length / 2));
});

test("la mascota coincide con el sprite salvo en unos pocos píxeles", () => {
    let distintos = 0;
    FILAS.forEach((filas, media) => {
        const linea = PET[Math.floor(media / 2)] ?? "";
        for (const fila of filas) {
            for (let x = 0; x < ANCHO_PET * 2; x++) {
                const cuartos = CUARTOS.indexOf(linea[Math.floor(x / 2)] ?? "");
                assert.notEqual(cuartos, -1);
                const lleno = (cuartos & (1 << ((media % 2) * 2 + (x % 2)))) !== 0;
                if (lleno !== (SPRITE[fila]?.[x] === "#")) {
                    distintos++;
                }
            }
        }
    });
    assert.ok(distintos <= 4, `${distintos} píxeles distintos`);
});
