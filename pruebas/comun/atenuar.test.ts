import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { compositeTuiLine, parseColor, stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, TUI } from "@earendil-works/pi-tui";
import { atenuarDetras, velarLinea, velarPantalla, veloDeTema } from "../../src/comun/atenuar.ts";
import type { Velo } from "../../src/comun/atenuar.ts";

const F = "\x1b[48;5;233m";
const L = "\x1b[38;5;240m";
const VELO: Velo = { fondo: F, letra: L };

test("el velo quita los colores y cubre la línea hasta el borde", () => {
    assert.equal(velarLinea("a\x1b[1mb\x1b[0mc", 6, VELO), `${F}${L}abc   \x1b[0m`);
    assert.equal(velarLinea("", 3, VELO), `${F}${L}   \x1b[0m`);
    // Las imágenes se dejan como están.
    const imagen = "\x1b_Ga=T;datos\x1b\\";
    assert.equal(velarLinea(imagen, 10, VELO), imagen);
});

const PANEL = { row: 1, col: 4, width: 6, height: 2 };

// Como la compone Pi: el panel encima del fondo, que tiene estilos.
function pantalla() {
    const fondo = "01\x1b[1m23456789abcd\x1b[0mef";
    const encima = (texto: string) => compositeTuiLine(fondo, texto, PANEL.col, PANEL.width, 16);
    return [
        "desplazada fuera",
        fondo,
        encima("\x1b[36m╭────╮\x1b[39m"),
        encima("\x1b[36m╰adió╯\x1b[39m"),
        "corta",
    ];
}

test("vela la pantalla salvo el panel y lo desplazado", () => {
    const lineas = pantalla();
    const resultado = velarPantalla(lineas, 16, 4, PANEL, VELO);
    // Lo que quedó por encima de la pantalla no se toca.
    assert.equal(resultado[0], lineas[0]);
    resultado.slice(1).forEach((linea, i) => {
        assert.equal(visibleWidth(linea), 16, `fila ${i + 1}`);
        assert.ok(linea.startsWith(F + L), `fila ${i + 1}`);
    });
    assert.equal(stripTerminalSequences(resultado[4]!), "corta           ");
    // El panel queda como estaba, salvo el fondo de sus esquinas.
    assert.ok(resultado[2]!.includes("\x1b[36m"));
    assert.equal(stripTerminalSequences(resultado[2]!), "0123╭────╮abcdef");
    assert.equal(stripTerminalSequences(resultado[3]!), "0123╰adió╯abcdef");
    // Justo antes de cada esquina se pone el fondo del velo; lo de dentro
    // del panel no lo lleva.
    const conVelo = (texto: string) => new RegExp(`\\x1b\\[48;5;233m(\\x1b\\[[0-9;]*m)*${texto}`);
    for (const [fila, esquinas] of [[2, "╭╮"], [3, "╰╯"]] as const) {
        for (const esquina of esquinas) {
            assert.match(resultado[fila]!, conVelo(esquina), `${fila} ${esquina}`);
        }
        assert.doesNotMatch(resultado[fila]!, conVelo("[─a]"), `fila ${fila}`);
    }
});

function tema(opciones: Partial<Theme>): Theme {
    return {
        appearance: "dark",
        colors: { text: parseColor("#cccccc") },
        getColorMode: () => "truecolor",
        ...opciones,
    } as unknown as Theme;
}

test("el velo es más oscuro que el fondo del tema, o casi negro sin él", (t) => {
    const carpeta = mkdtempSync(join(tmpdir(), "qode-velo-"));
    t.after(() => rmSync(carpeta, { recursive: true }));
    const ruta = join(carpeta, "tema.json");
    writeFileSync(ruta, JSON.stringify({ vars: { fondo: "#202020" }, export: { pageBg: "fondo" } }));

    const conFondo = veloDeTema(tema({ sourcePath: ruta }));
    assert.equal(conFondo.fondo, "\x1b[48;2;18;18;18m");
    const sinFondo = veloDeTema(tema({}));
    assert.equal(sinFondo.fondo, "\x1b[48;2;14;14;14m");
    // El texto, entre el suyo y el del velo.
    assert.equal(sinFondo.letra, "\x1b[38;2;71;71;71m");
    // En un tema claro, un gris claro.
    assert.equal(veloDeTema(tema({ appearance: "light" })).fondo, "\x1b[48;2;217;217;217m");
});

class TuiFalsa {
    overlayStack: { component: Component }[] = [];
    renderedOverlayLayouts: unknown[] = [];
    compositeOverlays(lineas: string[], _ancho: number, _alto: number) {
        return [...lineas];
    }
}

const TEMA = tema({});

test("vela mientras el panel está abierto y luego se quita sola", () => {
    const tui = new TuiFalsa();
    const panel: Component = { render: () => [], invalidate() {} };
    const otro: Component = { render: () => [], invalidate() {} };
    tui.overlayStack.push({ component: otro }, { component: panel });
    tui.renderedOverlayLayouts = [{ entry: { component: panel }, ...PANEL }];
    atenuarDetras(tui as unknown as TUI, panel, TEMA);

    const lineas = pantalla();
    assert.deepEqual(tui.compositeOverlays(lineas, 16, 4), velarPantalla(lineas, 16, 4, PANEL, veloDeTema(TEMA)));

    tui.overlayStack.pop();
    assert.deepEqual(tui.compositeOverlays(lineas, 16, 4), lineas);
    assert.ok(!Object.hasOwn(tui, "compositeOverlays"), "vuelve a la de Pi");
});

test("dos paneles seguidos se quitan en orden", () => {
    const tui = new TuiFalsa();
    const primero: Component = { render: () => [], invalidate() {} };
    const segundo: Component = { render: () => [], invalidate() {} };
    tui.overlayStack.push({ component: primero });
    atenuarDetras(tui as unknown as TUI, primero, TEMA);
    // El segundo se abre antes de que el primero se haya quitado.
    tui.overlayStack = [{ component: segundo }];
    tui.renderedOverlayLayouts = [{ entry: { component: segundo }, ...PANEL }];
    atenuarDetras(tui as unknown as TUI, segundo, TEMA);

    const lineas = pantalla();
    assert.deepEqual(tui.compositeOverlays(lineas, 16, 4), velarPantalla(lineas, 16, 4, PANEL, veloDeTema(TEMA)));
    tui.overlayStack = [];
    assert.deepEqual(tui.compositeOverlays(lineas, 16, 4), lineas);
    assert.deepEqual(tui.compositeOverlays(lineas, 16, 4), lineas);
    assert.ok(!Object.hasOwn(tui, "compositeOverlays"));
});
