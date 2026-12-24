import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { ANCHO_MINI, SPRITE } from "../../../src/comun/pet.ts";
import { octante } from "../../../src/comun/puntos.ts";
import {
    TAMANO_ENTERO,
    TAMANO_MINI,
    dibujarTamano,
    dibujoMini,
    silueta,
} from "../../../src/comun/null/tamano.ts";

const dibujo = (puntos: boolean[][]) => puntos.map((fila) => fila.map((lleno) => (lleno ? "#" : ".")).join(""));

test("entero tiene exactamente los píxeles del sprite", () => {
    assert.deepEqual(dibujo(silueta(TAMANO_ENTERO)), SPRITE);
});

test("en miniatura tiene un punto por cada dos píxeles del sprite", () => {
    // Las filas del sprite que representa cada fila de puntos.
    const filas = [0, 2, 4, 6, 8, 10, 12, 14, 15, 17, 19, 21, 23];
    assert.deepEqual(
        dibujo(silueta(TAMANO_MINI)),
        filas.map((fila) => SPRITE[fila]!.replace(/../g, (par) => (par.includes("#") ? "#" : "."))),
    );
});

test("la miniatura es la aprobada, en octantes donde se sabe que se dibujan y si no en braille", () => {
    const OCTANTES = [" ▟𜷤𜴧𜴧𜴱▙", " █▌𜵕 🯧▐", "𜴤█𜷤▄▄▄𜵯", "  𜺫𜺨 🮂 "];
    const BRAILLE = [" ⣼⣷⠤⠤⠼⣧", " ⣿⡇⡢ ⠰⢸", "⠳⣿⣷⣤⣤⣤⡾", "  ⠈⠁ ⠉ "];
    assert.deepEqual(dibujoMini({ TERM: "xterm-256color", KITTY_WINDOW_ID: "1" }), OCTANTES);
    assert.deepEqual(dibujoMini({ TERM: "foot" }), OCTANTES);
    assert.deepEqual(dibujoMini({ TERM: "xterm-256color" }), BRAILLE);
    assert.deepEqual(dibujoMini({}), BRAILLE);
    assert.ok([...OCTANTES, ...BRAILLE].every((linea) => visibleWidth(linea) === ANCHO_MINI));
});

test("en todos los tamaños conserva las proporciones, las orejas y los dos ojos", () => {
    for (let ancho = TAMANO_MINI; ancho <= TAMANO_ENTERO; ancho++) {
        const puntos = silueta(ancho);
        assert.ok(Math.abs(puntos.length - (ancho * SPRITE.length) / TAMANO_ENTERO) <= 0.5);
        // Dos orejas en la primera fila.
        assert.equal(dibujo(puntos)[0]!.match(/#+/g)!.length, 2, `${ancho}`);
        // Alguna fila corta la cabeza, los dos ojos y el otro lado de la cara.
        const conOjos = dibujo(puntos).filter((fila) => (fila.match(/#+/g) ?? []).length >= 4);
        assert.ok(conOjos.length >= 1, `sin ojos a ${ancho}`);
    }
});

test("se puede correr dentro de la celda sin perder puntos", () => {
    const llenos = silueta(19).flat().filter(Boolean).length;
    const contar = (lineas: string[]) =>
        [...lineas.join("")].reduce((suma, c) => {
            const bits = Array.from({ length: 256 }, (_, i) => i).find((i) => octante(i) === c)!;
            return suma + bits.toString(2).replaceAll("0", "").length;
        }, 0);
    for (const derecha of [0, 1]) {
        for (const abajo of [0, 1, 2, 3]) {
            const lineas = dibujarTamano(19, octante, derecha, abajo);
            assert.equal(contar(lineas), llenos);
            assert.equal(new Set(lineas.map(visibleWidth)).size, 1);
        }
    }
});
