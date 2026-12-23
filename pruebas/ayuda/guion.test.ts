import assert from "node:assert/strict";
import { test } from "node:test";
import { Guion, cumple } from "../../src/extensiones/ayuda/guion.ts";
import type { PasoLeccion } from "../../src/extensiones/ayuda/lecciones.ts";

const decir = (texto: string) => () => texto;

test("cada espera se cumple solo con su señal", () => {
    assert.equal(cumple("seguir", { tipo: "seguir" }), true);
    assert.equal(cumple("seguir", { tipo: "enviado", texto: "" }), false);
    assert.equal(cumple({ enviado: "/session" }, { tipo: "enviado", texto: " /session" }), true);
    assert.equal(cumple({ enviado: "/session" }, { tipo: "enviado", texto: "/new" }), false);
    assert.equal(cumple({ enviado: "" }, { tipo: "enviado", texto: "hola" }), true);
    assert.equal(cumple({ editor: "/skill:" }, { tipo: "editor", texto: "/skill:pdf " }), true);
    assert.equal(cumple({ editor: "/skill:" }, { tipo: "enviado", texto: "/skill:pdf hazlo" }), true);
    assert.equal(cumple({ editor: "/" }, { tipo: "editor", texto: "hola" }), false);
    assert.equal(cumple("menu-abierto", { tipo: "menu", abierto: true }), true);
    assert.equal(cumple("menu-abierto", { tipo: "menu", abierto: false }), false);
    assert.equal(cumple("menu-cerrado", { tipo: "menu", abierto: false }), true);
    assert.equal(cumple("respuesta", { tipo: "evento", nombre: "respuesta" }), true);
    assert.equal(cumple("respuesta", { tipo: "evento", nombre: "modelo" }), false);
});

test("avanza, retrocede, salta y termina", () => {
    const pasos: PasoLeccion[] = [
        { texto: decir("a") },
        { texto: decir("b"), espera: "menu-abierto" },
        { texto: decir("c"), espera: { editor: "/skill:" }, retroceder: "menu-cerrado" },
        { texto: decir("d"), espera: { enviado: "/skill:" } },
        { texto: decir("e"), espera: "respuesta" },
    ];
    const guion = new Guion(pasos);
    assert.equal(guion.esperaSeguir, true);
    assert.equal(guion.senal({ tipo: "menu", abierto: true }), false);
    assert.equal(guion.senal({ tipo: "seguir" }), true);
    assert.equal(guion.esperaSeguir, false);
    guion.senal({ tipo: "menu", abierto: true });
    assert.equal(guion.paso?.texto({} as never), "c");
    // Cerrar el menú sin elegir vuelve a pedir que se abra.
    assert.equal(guion.senal({ tipo: "menu", abierto: false }), true);
    assert.equal(guion.paso?.texto({} as never), "b");
    guion.senal({ tipo: "menu", abierto: true });
    // Escribirlo y enviarlo a la vez cumple los dos pasos.
    guion.senal({ tipo: "enviado", texto: "/skill:pdf extrae" });
    assert.equal(guion.paso?.texto({} as never), "e");
    guion.saltar();
    assert.equal(guion.terminado, true);
    guion.saltar();
    assert.equal(guion.numero, 5);
    guion.atras();
    assert.equal(guion.paso?.texto({} as never), "e");
});
