import assert from "node:assert/strict";
import { test } from "node:test";
import { ANCHO_PET, PET } from "../../../src/comun/pet.ts";
import {
    ALTO_MASCOTA,
    PERIODO_FLOTACION,
    flotacion,
    interpolar,
    lineasMascota,
    medidaBloque,
    ubicar,
} from "../../../src/comun/null/movimiento.ts";

const PANTALLA = { filas: 34, columnas: 110 };
const BLOQUE = medidaBloque({ ancho: 40, alto: 7 });

test("se pone debajo de la zona y su marco, centrado con ella", () => {
    const zona = { id: "carpeta", fila: 0, col: 8, ancho: 20, alto: 1 };
    assert.deepEqual(ubicar(zona, false, BLOQUE, PANTALLA), { fila: 2, col: 0 });
    const centro = { id: "x", fila: 10, col: 50, ancho: 10, alto: 1 };
    const { fila, col } = ubicar(centro, false, BLOQUE, PANTALLA);
    assert.equal(fila, 12);
    assert.ok(Math.abs(col + BLOQUE.ancho / 2 - 55) <= 0.5);
});

test("si no cabe debajo, va encima; y nunca sale de la pantalla", () => {
    const editor = { id: "editor", fila: 30, col: 0, ancho: 110, alto: 3, borde: "dentro" as const };
    assert.deepEqual(ubicar(editor, false, BLOQUE, PANTALLA), { fila: 30 - BLOQUE.alto, col: Math.round(55 - BLOQUE.ancho / 2) });
    const derecha = { id: "modelo", fila: 0, col: 100, ancho: 10, alto: 1 };
    assert.equal(ubicar(derecha, false, BLOQUE, PANTALLA).col, PANTALLA.columnas - BLOQUE.ancho);
    const enorme = { ancho: 200, alto: 50 };
    assert.deepEqual(ubicar(derecha, false, enorme, PANTALLA), { fila: 0, col: 0 });
});

test("al posarse queda sobre la zona; sin zona, en el centro", () => {
    const mascota = { id: "mascota", fila: 10, col: 29, ancho: ANCHO_PET, alto: PET.length };
    assert.deepEqual(ubicar(mascota, true, BLOQUE, PANTALLA), { fila: 9, col: 29 });
    assert.deepEqual(ubicar(undefined, false, BLOQUE, PANTALLA), {
        fila: Math.floor((34 - BLOQUE.alto) / 2),
        col: Math.floor((110 - BLOQUE.ancho) / 2),
    });
});

test("viaja frenando al llegar", () => {
    const desde = { fila: 0, col: 0 };
    const hasta = { fila: 10, col: 100 };
    assert.deepEqual(interpolar(desde, hasta, 0), desde);
    assert.deepEqual(interpolar(desde, hasta, 1), hasta);
    assert.deepEqual(interpolar(desde, hasta, 2), hasta);
    const mitad = interpolar(desde, hasta, 0.5);
    assert.ok(mitad.col > 50, "a mitad de tiempo ya pasó la mitad del camino");
});

test("flota una fila sin deformarse", () => {
    assert.equal(flotacion(0), 0);
    assert.equal(flotacion(PERIODO_FLOTACION * 0.75), 1);
    assert.equal(flotacion(PERIODO_FLOTACION), 0);
    for (const subida of [0, 1] as const) {
        const lineas = lineasMascota(subida);
        assert.equal(lineas.length, ALTO_MASCOTA);
        const dibujo = lineas.map((l) => l.slice(0, ANCHO_PET));
        assert.deepEqual(dibujo.slice(subida ? 0 : 1, subida ? -1 : undefined), PET);
        assert.equal(new Set(lineas.map((l) => l.length)).size, 1);
    }
});

test("debajo de un ancla va siempre debajo, sin margen de marco", () => {
    const atajos = { id: "atajo:commands", fila: 19, col: 40, ancho: 10, alto: 1 };
    assert.equal(ubicar(atajos, false, BLOQUE, PANTALLA, true).fila, 20);
    // Aunque no quepa entero: antes tapa lo de abajo que el ancla.
    const bajo = { ...atajos, fila: 30 };
    assert.equal(ubicar(bajo, false, BLOQUE, PANTALLA, true).fila, PANTALLA.filas - BLOQUE.alto);
});
