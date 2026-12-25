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

// Cuánto se corrió null, entero: lo dicen las orejas, que nada tapa ni cambia.
const mini = silueta(TAMANO_MINI);
function corrido(filas: string[]) {
    const dy = filas.findIndex((fila) => fila.slice(0, 14).includes("#"));
    const dx = filas[dy]!.indexOf("#") - mini[0]!.indexOf(true);
    return { dx, dy };
}

test("null se mueve en todas, un punto como mucho y sin deformarse", () => {
    for (const actividad of ACTIVIDADES) {
        const sitios = new Set<string>();
        for (const ms of momentos) {
            const filas = dibujo(actividad, ms);
            const { dx, dy } = corrido(filas);
            sitios.add(`${dx},${dy}`);
            assert.ok(dx >= 0 && dx <= 1 && dy >= 0 && dy <= 1, `${actividad} ${dx},${dy}`);
            // Las orejas, la cabeza y los lados de la cara. Más allá de su última
            // columna puede empezar el brazo.
            for (let y = 0; y < 11; y++) {
                for (let x = 0; x < TAMANO_MINI; x++) {
                    const cara = x >= 6 && x < 12 && y >= 4 && y < 9;
                    if (!cara) {
                        assert.equal(filas[y + dy]![x + dx] === "#", mini[y]![x], `${actividad} ${ms} ${x},${y}`);
                    }
                }
            }
        }
        assert.ok(sitios.size > 1, `${actividad}: null no se mueve`);
    }
});

test("los ojos conservan su forma miren donde miren", () => {
    const ojos = (filas: string[], dx = 0, dy = 0) =>
        filas
            .slice(4 + dy, 9 + dy)
            .map((fila) => fila.slice(6 + dx, 12 + dx))
            .filter((fila) => fila.includes("#"));
    const normales = ojos(mini.map((fila) => fila.map((p) => (p ? "#" : ".")).join("")));
    assert.equal(normales.length, 3);
    for (const actividad of ["pensando", "explorando", "construyendo", "ejecutando"] as const) {
        for (const ms of momentos) {
            const filas = dibujo(actividad, ms);
            const { dx, dy } = corrido(filas);
            assert.deepEqual(ojos(filas, dx, dy), normales, `${actividad} ${ms}`);
        }
    }
});

test("ninguna pieza se sale del sitio ni null pisa el teclado", () => {
    for (const ms of momentos) {
        const filas = dibujo("ejecutando", ms);
        assert.equal(filas[15]!.slice(8, 25), "O".repeat(17));
        // El pie pulsa una tecla o está levantado.
        assert.match(filas[13]!, /^\.+(##\.+)?$/);
    }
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
