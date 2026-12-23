import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { ANCHO_TEXTO, FILA_COLITA, dibujarGlobo } from "../../src/extensiones/guia/globo.ts";

const sinColor = (_color: string, texto: string) => texto;
const TEXTO = "The folder qode works in. It reads files freely, but asks you before changing them.";

test("ajusta el texto dentro de un globo redondeado con colita y pie", () => {
    const globo = dibujarGlobo(TEXTO, 3, 10, 120, sinColor);
    assert.match(globo[0]!, /^ ╭─+╮$/);
    assert.match(globo.at(-1)!, /^ ╰─+╯$/);
    assert.match(globo[FILA_COLITA]!, /^◀│/);
    assert.match(globo.at(-2)!, /│ enter next · ← back · esc skip +3\/10 │$/);
    assert.equal(new Set(globo.map(visibleWidth)).size, 1);
    assert.ok(visibleWidth(globo[0]!) <= ANCHO_TEXTO + 5);
    const texto = globo
        .slice(1, -3)
        .map((linea) => linea.slice(3, -2).trim())
        .join(" ");
    assert.equal(texto, TEXTO);
});

test("el último paso dice done y el pie cabe con números largos", () => {
    const globo = dibujarGlobo("Bye.", 12, 12, 120, sinColor);
    assert.match(globo.at(-2)!, /enter done · ← back · esc skip +12\/12 │$/);
});

test("nunca supera el ancho disponible ni deja escapar secuencias", () => {
    for (let columnas = 1; columnas <= 60; columnas++) {
        for (const linea of dibujarGlobo(`${TEXTO}\u001b[2J`, 10, 12, columnas, sinColor)) {
            assert.ok(visibleWidth(linea) <= columnas, `${columnas}: ${linea}`);
            assert.doesNotMatch(linea, /\u001b/);
        }
    }
});

test("con más ancho de texto ocupa menos filas", () => {
    const estrecho = dibujarGlobo(TEXTO, 1, 2, 120, sinColor);
    const ancho = dibujarGlobo(TEXTO, 1, 2, 120, sinColor, 80);
    assert.ok(ancho.length < estrecho.length);
    assert.ok(ancho.every((linea) => visibleWidth(linea) <= 120));
});
