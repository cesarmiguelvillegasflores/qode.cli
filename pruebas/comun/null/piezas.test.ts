import assert from "node:assert/strict";
import { test } from "node:test";
import { marco } from "../../../src/comun/null/piezas.ts";
import type { Pieza } from "../../../src/comun/null/piezas.ts";

// Dibuja las piezas en una pantalla de texto para comparar el resultado.
function pantalla(piezas: Pieza[], filas: number, columnas: number) {
    const celdas = Array.from({ length: filas }, () => Array<string>(columnas).fill("."));
    for (const { fila, col, lineas } of piezas) {
        lineas.forEach((linea, i) =>
            Array.from(linea).forEach((c, j) => {
                assert.ok(fila + i < filas && col + j < columnas, "se sale de la pantalla");
                celdas[fila + i]![col + j] = c;
            }),
        );
    }
    return celdas.map((fila) => fila.join(""));
}

test("rodea la zona con un borde redondeado", () => {
    const zona = { id: "z", fila: 1, col: 2, ancho: 3, alto: 2 };
    assert.deepEqual(pantalla(marco(zona, 5, 8), 5, 8), [
        ".╭───╮..",
        ".│...│..",
        ".│...│..",
        ".╰───╯..",
        "........",
    ]);
});

test("en la fila 0 queda como un bolsillo abierto arriba", () => {
    const zona = { id: "qode", fila: 0, col: 1, ancho: 4, alto: 1 };
    assert.deepEqual(pantalla(marco(zona, 3, 8), 3, 8), [
        "│....│..",
        "╰────╯..",
        "........",
    ]);
});

test("recorta lo que cae fuera de la pantalla", () => {
    const zona = { id: "z", fila: 0, col: 3, ancho: 5, alto: 1 };
    assert.deepEqual(pantalla(marco(zona, 2, 8), 2, 8), [
        "..│.....",
        "..╰─────",
    ]);
    assert.deepEqual(marco({ id: "z", fila: 9, col: 0, ancho: 3, alto: 1 }, 5, 8), []);
});

test("«dentro» pone solo esquinas y lados sobre el contorno", () => {
    const zona = { id: "editor", fila: 1, col: 0, ancho: 6, alto: 3, borde: "dentro" as const };
    assert.deepEqual(pantalla(marco(zona, 5, 6), 5, 6), [
        "......",
        "╭....╮",
        "│....│",
        "╰....╯",
        "......",
    ]);
});

test("con flechas solo señala los lados de la fila, sin tapar las de alrededor", () => {
    const piezas = marco({ id: "comando:x", fila: 5, col: 10, ancho: 20, alto: 1, borde: "flechas" }, 40, 100);
    assert.deepEqual(piezas, [
        { fila: 5, col: 9, lineas: ["▶"] },
        { fila: 5, col: 30, lineas: ["◀"] },
    ]);
});
