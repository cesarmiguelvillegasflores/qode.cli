import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { ACTIVIDADES } from "../../src/comun/actividad.ts";
import type { Actividad } from "../../src/comun/actividad.ts";
import { TAMANO_MINI, silueta } from "../../src/comun/null/tamano.ts";
import { ANCHO_MINI } from "../../src/comun/pet.ts";
import { braille, octante } from "../../src/comun/puntos.ts";
import { ANCHO_OBJETO, dibujarPose, fotogramaDe, pintarPose } from "../../src/extensiones/chat/poses.ts";

const plano = (texto: string) => texto;
// Un momento de cada fotograma, durante una vuelta larga.
const momentos = Array.from({ length: 60 }, (_, i) => i * 50);
const dibujo = (actividad: Actividad, ms: number) =>
    dibujarPose(actividad, ms).map((fila) =>
        fila.map((punto) => (punto === "null" ? "#" : punto === "objeto" ? "O" : ".")).join(""),
    );

test("todas ocupan las cuatro filas de null y su ancho más el del objeto", () => {
    for (const actividad of ACTIVIDADES) {
        for (const ms of momentos) {
            const lienzo = dibujarPose(actividad, ms);
            assert.equal(lienzo.length, 16);
            assert.ok(lienzo.every((fila) => fila.length === (ANCHO_MINI + ANCHO_OBJETO) * 2), actividad);
            for (const trazo of [octante, braille]) {
                for (let columnas = ANCHO_MINI; columnas <= ANCHO_MINI + ANCHO_OBJETO; columnas++) {
                    const filas = pintarPose(lienzo, columnas, trazo, plano, plano);
                    assert.ok(filas.length === 4 && filas.every((fila) => visibleWidth(fila) === columnas));
                }
            }
        }
        assert.ok(new Set(momentos.map((ms) => fotogramaDe(actividad, ms))).size > 1, `${actividad} no se mueve`);
    }
});

test("null no se deforma: fuera de la cara y los pies es la miniatura", () => {
    const mini = silueta(TAMANO_MINI);
    for (const actividad of ACTIVIDADES) {
        for (const ms of momentos) {
            const lienzo = dibujarPose(actividad, ms);
            // Las orejas, la cabeza y los lados de la cara.
            for (let y = 0; y < 11; y++) {
                for (let x = 0; x < TAMANO_MINI; x++) {
                    const ojos = x >= 6 && x < 12 && y >= 4 && y < 9;
                    if (!ojos) {
                        assert.equal(lienzo[y]![x] === "null", mini[y]![x], `${actividad} ${x},${y}`);
                    }
                }
            }
        }
    }
});

test("los ojos conservan su forma al mirar arriba o abajo", () => {
    const ojos = (filas: string[]) =>
        filas.slice(4, 9).map((fila) => fila.slice(6, 12)).filter((fila) => fila.includes("#"));
    const normales = ojos(silueta(TAMANO_MINI).map((fila) => fila.map((p) => (p ? "#" : ".")).join("")));
    for (const actividad of ["pensando", "explorando", "construyendo", "ejecutando"] as const) {
        assert.deepEqual(ojos(dibujo(actividad, 0)), normales, actividad);
    }
});

test("son las aprobadas", () => {
    assert.deepEqual(dibujo("pensando", 1200).slice(0, 12).map((f) => f.slice(14)), [
        "...OO.OOOO..",
        "..OOOOOOOOO.",
        ".OOOOOOOOOOO",
        ".OO.OO.OO.OO",
        ".OOOOOOOOOOO",
        "..OOOOOOOOO.",
        "...OOOO.OO..",
        "............",
        "..OO........",
        "..OO........",
        "............",
        ".O..........",
    ]);
    // El pie pulsa la tecla.
    assert.equal(dibujo("ejecutando", 0)[13]!.trim(), ".".repeat(26));
    assert.equal(dibujo("ejecutando", 160)[13]!.slice(10, 12), "##");
});

test("cada parte va en su color, y una celda compartida en el de quien más la llena", () => {
    const fila = pintarPose(
        [
            ["null", undefined, "objeto", undefined, "null", "objeto"],
            [undefined, undefined, undefined, undefined, "objeto", undefined],
            ...Array.from({ length: 14 }, () => Array<undefined>(6).fill(undefined)),
        ],
        3,
        braille,
        () => "n",
        () => "o",
    )[0];
    assert.equal(fila, "noo");
});
