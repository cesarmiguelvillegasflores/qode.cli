import assert from "node:assert/strict";
import { test } from "node:test";
import { braille, octante } from "../../src/comun/puntos.ts";
import { dibujarIcono } from "../../src/extensiones/lateral/barra.ts";
import { ICONOS } from "../../src/extensiones/lateral/iconos.ts";
import { PANELES } from "../../src/extensiones/lateral/paneles.ts";

test("cada icono conserva todos sus píxeles", () => {
    for (const trazo of [braille, octante]) {
        const puntosDe = new Map(Array.from({ length: 256 }, (_, bits) => [trazo(bits), bits]));
        for (const panel of PANELES) {
            const celdas = dibujarIcono(panel, trazo).map((linea) => [...linea].map((c) => puntosDe.get(c)!));
            const leido = ICONOS[panel].map((fila, y) =>
                [...fila]
                    .map((_, x) => ((celdas[y >> 2]![x >> 1]! >> ((y % 4) * 2 + (x % 2))) & 1 ? "#" : "."))
                    .join(""),
            );
            assert.deepEqual(leido, ICONOS[panel]);
        }
    }
});
