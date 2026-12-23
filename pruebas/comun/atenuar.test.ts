import assert from "node:assert/strict";
import { test } from "node:test";
import { compositeTuiLine, stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, TUI } from "@earendil-works/pi-tui";
import { atenuarDetras, atenuarLinea, atenuarPantalla } from "../../src/comun/atenuar.ts";

const TENUE = "\x1b[2m";

test("pone en tenue la línea y lo repite tras cada estilo", () => {
    const linea = "a\x1b[1mb\x1b[0mc";
    const tenue = atenuarLinea(linea);
    assert.equal(tenue, `${TENUE}a\x1b[1m${TENUE}b\x1b[0m${TENUE}c`);
    assert.equal(stripTerminalSequences(tenue), "abc");
    assert.equal(atenuarLinea(""), "");
    // Las imágenes se dejan como están.
    const imagen = "\x1b_Ga=T;datos\x1b\\";
    assert.equal(atenuarLinea(imagen), imagen);
});

const PANEL = { row: 1, col: 4, width: 6, height: 2 };

// Como la compone Pi: el panel encima del fondo, que tiene estilos.
function pantalla() {
    const fondo = "01\x1b[1m23456789abcd\x1b[0mef";
    const encima = (texto: string) =>
        compositeTuiLine(fondo, texto, PANEL.col, PANEL.width, 16);
    return [
        "desplazada fuera",
        fondo,
        encima("\x1b[36m│hola│\x1b[39m"),
        encima("\x1b[36m│adió│\x1b[39m"),
        fondo,
    ];
}

test("atenúa la pantalla salvo el panel y lo desplazado", () => {
    const lineas = pantalla();
    const resultado = atenuarPantalla(lineas, 16, 4, PANEL);
    // Lo que quedó por encima de la pantalla no se toca.
    assert.equal(resultado[0], lineas[0]);
    resultado.forEach((linea, i) => {
        assert.equal(stripTerminalSequences(linea), stripTerminalSequences(lineas[i]!), `fila ${i}`);
        assert.ok(visibleWidth(linea) <= 16);
    });
    for (const i of [1, 4]) {
        assert.ok(resultado[i]!.startsWith(TENUE));
    }
    // El panel queda como estaba; lo de los lados, en tenue.
    for (const [i, texto] of [[2, "\x1b[36m│hola│"], [3, "\x1b[36m│adió│"]] as const) {
        assert.ok(resultado[i]!.includes(texto), `fila ${i}`);
        assert.ok(resultado[i]!.startsWith(TENUE));
        assert.ok(resultado[i]!.endsWith(`${TENUE}ef`), `fila ${i}`);
    }
});

class TuiFalsa {
    overlayStack: { component: Component }[] = [];
    renderedOverlayLayouts: unknown[] = [];
    compositeOverlays(lineas: string[], _ancho: number, _alto: number) {
        return [...lineas];
    }
}

test("atenúa mientras el panel está abierto y luego se quita sola", () => {
    const tui = new TuiFalsa();
    const panel: Component = { render: () => [], invalidate() {} };
    const otro: Component = { render: () => [], invalidate() {} };
    tui.overlayStack.push({ component: otro }, { component: panel });
    tui.renderedOverlayLayouts = [{ entry: { component: panel }, ...PANEL }];
    atenuarDetras(tui as unknown as TUI, panel);

    const lineas = pantalla();
    assert.deepEqual(tui.compositeOverlays(lineas, 16, 4), atenuarPantalla(lineas, 16, 4, PANEL));

    tui.overlayStack.pop();
    assert.deepEqual(tui.compositeOverlays(lineas, 16, 4), lineas);
    assert.ok(!Object.hasOwn(tui, "compositeOverlays"), "vuelve a la de Pi");
});

test("dos paneles seguidos se quitan en orden", () => {
    const tui = new TuiFalsa();
    const primero: Component = { render: () => [], invalidate() {} };
    const segundo: Component = { render: () => [], invalidate() {} };
    tui.overlayStack.push({ component: primero });
    atenuarDetras(tui as unknown as TUI, primero);
    // El segundo se abre antes de que el primero se haya quitado.
    tui.overlayStack = [{ component: segundo }];
    tui.renderedOverlayLayouts = [{ entry: { component: segundo }, ...PANEL }];
    atenuarDetras(tui as unknown as TUI, segundo);

    const lineas = pantalla();
    assert.deepEqual(tui.compositeOverlays(lineas, 16, 4), atenuarPantalla(lineas, 16, 4, PANEL));
    tui.overlayStack = [];
    assert.deepEqual(tui.compositeOverlays(lineas, 16, 4), lineas);
    assert.deepEqual(tui.compositeOverlays(lineas, 16, 4), lineas);
    assert.ok(!Object.hasOwn(tui, "compositeOverlays"));
});
