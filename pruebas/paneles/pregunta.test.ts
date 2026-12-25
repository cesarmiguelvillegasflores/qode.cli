import assert from "node:assert/strict";
import { test } from "node:test";
import { stripVTControlCharacters } from "node:util";
import { ExtensionSelectorComponent, initTheme } from "@earendil-works/pi-coding-agent";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import { acotar } from "../../src/extensiones/paneles/pregunta.ts";

initTheme("dark");

const RE_PAG = "\x1b[5~";
const AV_PAG = "\x1b[6~";

function preparar(lineas: number, alto: number) {
    const elegidas: string[] = [];
    const texto = Array.from({ length: lineas }, (_, i) => `linea${i + 1};`).join("\n");
    const pregunta = new ExtensionSelectorComponent(
        `Allow bash?\n\n${texto}`,
        ["Once", "Session", "Block"],
        (elegida) => elegidas.push(elegida),
        () => {},
    );
    const estado = { alto };
    acotar(pregunta, {
        alto: () => estado.alto,
        tema: () => ({ fg: (_c: string, t: string) => t }) as unknown as Theme,
    });
    const ver = (ancho = 60) => pregunta.render(ancho).map(stripVTControlCharacters);
    return { pregunta, estado, elegidas, ver, todo: () => ver().join("\n") };
}

test("un comando más alto que la pantalla deja ver siempre las opciones", () => {
    const p = preparar(80, 20);
    assert.equal(p.ver().length, 20);
    assert.match(p.todo(), /Allow bash\?/);
    assert.match(p.todo(), /Lines 1-\d+ of 82/);
    assert.match(p.todo(), /→ Once[^]*Session[^]*Block[^]*navigate/);
    // Se elige como siempre.
    p.pregunta.handleInput("\x1b[B");
    assert.match(p.todo(), /→ Session/);
    p.pregunta.handleInput("\r");
    assert.deepEqual(p.elegidas, ["Session"]);
});

test("se puede leer entero con las teclas de página, sin saltarse nada", () => {
    const p = preparar(80, 20);
    const vistas = new Set<string>();
    for (let i = 0; i < 40; i++) {
        p.todo().match(/linea\d+;/g)?.forEach((linea) => vistas.add(linea));
        p.pregunta.handleInput(AV_PAG);
    }
    assert.equal(vistas.size, 80);
    assert.match(p.todo(), /-82 of 82/);
    assert.match(p.todo(), /linea80;[^]*→ Once/);
    for (let i = 0; i < 40; i++) {
        p.pregunta.handleInput(RE_PAG);
    }
    assert.match(p.todo(), /Lines 1-/);
});

test("la rueda y shift con las flechas lo mueven de línea en línea", () => {
    const p = preparar(80, 20);
    p.ver();
    p.pregunta.handleMouse({ type: "wheel", wheelDelta: 3, x: 1, y: 1 } as TuiMouseEvent);
    assert.match(p.todo(), /Lines 4-/);
    p.pregunta.handleInput("\x1b[1;2A");
    assert.match(p.todo(), /Lines 3-/);
    p.pregunta.handleInput("\x1b[1;2B");
    assert.match(p.todo(), /Lines 4-/);
});

test("si cabe se queda como estaba y no toca las teclas de página", () => {
    const p = preparar(3, 30);
    assert.doesNotMatch(p.todo(), /Lines/);
    assert.equal((p.pregunta as any).capturesViewportInput, false);
    p.estado.alto = 10;
    assert.match(p.todo(), /Lines/);
    assert.equal((p.pregunta as any).capturesViewportInput, true);
});

test("cabe en el alto que haya y nunca pierde las opciones", () => {
    const p = preparar(80, 40);
    for (let alto = 10; alto <= 90; alto++) {
        p.estado.alto = alto;
        for (const ancho of [30, 60, 120]) {
            const lineas = p.ver(ancho);
            assert.ok(lineas.length <= alto, `${alto}: ${lineas.length}`);
            assert.ok(lineas.every((linea) => visibleWidth(linea) <= ancho));
            assert.match(lineas.join("\n"), /Once[^]*Session[^]*Block/);
        }
    }
});
