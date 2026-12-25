import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { DURACION_APARICION, dibujarAparicion } from "../../../src/comun/null/aparicion.ts";
import { TAMANO_ENTERO, dibujarTamano } from "../../../src/comun/null/tamano.ts";
import { braille, octante } from "../../../src/comun/puntos.ts";

const PANTALLA = { filas: 30, columnas: 100 };

test("al terminar es null tal cual, en su sitio", () => {
    for (const trazo of [octante, braille]) {
        const { punto, lineas } = dibujarAparicion({ fila: 10, col: 20 }, DURACION_APARICION, trazo, PANTALLA);
        const entero = dibujarTamano(TAMANO_ENTERO, trazo);
        const fila = 11 - punto.fila;
        const col = 20 - punto.col;
        const ancho = TAMANO_ENTERO / 2;
        assert.deepEqual(lineas.slice(fila, fila + entero.length).map((l) => [...l].slice(col, col + ancho).join("")), entero);
        // Y nada más alrededor.
        assert.equal(lineas.join("").replaceAll(" ", "").length, entero.join("").replaceAll(" ", "").length);
    }
});

test("empieza vacío, se va llenando y no se sale por las esquinas", () => {
    const nada = dibujarAparicion({ fila: 5, col: 5 }, 0, braille, PANTALLA);
    assert.equal(nada.lineas.join("").trim(), "");
    const cuenta = (ms: number) => dibujarAparicion({ fila: 5, col: 8 }, ms, braille, PANTALLA).lineas.join("").replaceAll(" ", "").length;
    assert.ok(cuenta(300) > 0 && cuenta(300) < cuenta(DURACION_APARICION));
    for (let ms = 0; ms <= DURACION_APARICION; ms += 50) {
        const { punto, lineas } = dibujarAparicion({ fila: 0, col: 0 }, ms, octante, PANTALLA);
        assert.ok(punto.fila >= 0 && punto.col >= 0);
        assert.equal(new Set(lineas.map(visibleWidth)).size, 1);
        const esquina = dibujarAparicion({ fila: 22, col: 86 }, ms, octante, PANTALLA);
        assert.ok(esquina.punto.fila + esquina.lineas.length <= 30);
        assert.ok(esquina.lineas.every((linea) => esquina.punto.col + visibleWidth(linea) <= 100));
    }
});
