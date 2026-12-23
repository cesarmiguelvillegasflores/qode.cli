import assert from "node:assert/strict";
import { test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { Escena, ubicarEscenario } from "../../../src/comun/null/escena.ts";
import type { Escenario } from "../../../src/comun/null/escena.ts";

const PIE = { ayuda: "enter next", cuenta: "1/2" };

function tuiFalsa(filas = 30, columnas = 100) {
    // En orden de apertura: el último se dibuja delante.
    const overlays: { abierto: () => boolean; render: () => string[]; opciones: any }[] = [];
    const tui = {
        terminal: { rows: filas, columns: columnas },
        requestRender() {},
        showOverlay(componente: any, opciones: any) {
            let quitado = false;
            overlays.push({ abierto: () => !quitado, render: () => componente.render(), opciones });
            return { hide: () => (quitado = true), setHidden() {} };
        },
    } as unknown as TUI;
    const abiertos = () => overlays.filter((o) => o.abierto());
    return { tui, overlays, abiertos };
}

const tema = { fg: (_c: string, t: string) => t } as unknown as Theme;

function crear(escenario: Escenario, opciones: { casa?: boolean } = {}) {
    const { tui, overlays, abiertos } = tuiFalsa();
    const tarjeta: string[] = [];
    let cerrada = 0;
    let actual = escenario;
    const escena = new Escena({
        tui,
        tema: () => tema,
        escenario: () => actual,
        ...(opciones.casa && { casa: () => ({ id: "mascota", fila: 10, col: 20, ancho: 14, alto: 7 }) }),
        avisarTarjeta: (estado) => void tarjeta.push(estado),
        alCerrar: () => void cerrada++,
    });
    escena.actualizar(Date.now() + 1000);
    return {
        escena,
        overlays,
        abiertos,
        tarjeta,
        cerrada: () => cerrada,
        cambiar: (nuevo: Escenario) => (actual = nuevo),
        texto: () => abiertos().flatMap((o) => o.render()).join("\n"),
    };
}

test("enmarca la zona, habla en el globo y al cerrar lo quita todo", () => {
    const t = crear({ texto: "This is the model.", pie: PIE, zona: { id: "modelo", fila: 0, col: 40, ancho: 10, alto: 1 } });
    assert.match(t.texto(), /This is the model\./);
    // null, el globo y las piezas del marco.
    assert.ok(t.abiertos().length > 2);
    t.escena.cerrar();
    assert.equal(t.abiertos().length, 0);
    assert.equal(t.cerrada(), 1);
    t.escena.cerrar();
    assert.equal(t.cerrada(), 1);
});

test("al frente vuelve a abrir sus overlays después de los demás", () => {
    const t = crear({ texto: "Hi.", pie: PIE, zona: { id: "x", fila: 5, col: 5, ancho: 4, alto: 1 } });
    const antes = t.abiertos().length;
    const menu = t.overlays.length;
    t.escena.alFrente();
    assert.equal(t.abiertos().length, antes);
    // Todos los abiertos son posteriores a lo que había.
    assert.ok(t.abiertos().every((o) => t.overlays.indexOf(o) >= menu));
    assert.match(t.texto(), /Hi\./);
});

test("sale de la tarjeta, vuelve a ella y avisa al inicio", () => {
    const t = crear({ texto: "Hi.", pie: PIE }, { casa: true });
    assert.deepEqual(t.tarjeta, ["sin-mascota"]);
    t.escena.actualizar(Date.now() + 5000);
    assert.deepEqual(t.tarjeta, ["sin-mascota", "solo-logo"]);
    t.escena.volver();
    t.escena.actualizar(Date.now() + 10_000);
    assert.deepEqual(t.tarjeta, ["sin-mascota", "solo-logo", "sin-mascota", "completa"]);
    assert.equal(t.cerrada(), 1);
});

test("sin zona va arriba a la derecha, abajo o en el centro", () => {
    const bloque = { ancho: 40, alto: 8 };
    const pantalla = { filas: 30, columnas: 100 };
    const base = { texto: "", pie: PIE };
    assert.deepEqual(ubicarEscenario({ ...base, lugar: "arriba" }, bloque, pantalla), { fila: 1, col: 59 });
    assert.deepEqual(ubicarEscenario({ ...base, lugar: "abajo" }, bloque, pantalla), { fila: 22, col: 30 });
    assert.deepEqual(ubicarEscenario(base, bloque, pantalla), { fila: 11, col: 30 });
    // Nunca fuera de una pantalla pequeña.
    assert.deepEqual(ubicarEscenario({ ...base, lugar: "arriba" }, bloque, { filas: 5, columnas: 30 }), { fila: 0, col: 0 });
});

test("junto a otra zona: se pone a su lado y sigue enmarcando la suya", () => {
    const bloque = { ancho: 40, alto: 8 };
    const pantalla = { filas: 40, columnas: 100 };
    const menu = { id: "menu", fila: 10, col: 17, ancho: 66, alto: 20 };
    const fila = { id: "comando:skill:x", fila: 15, col: 18, ancho: 64, alto: 1 };
    // Debajo del menú, no de la fila.
    assert.equal(ubicarEscenario({ texto: "", pie: PIE, zona: fila, junto: menu }, bloque, pantalla).fila, 31);
});
