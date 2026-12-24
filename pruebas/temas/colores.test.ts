import assert from "node:assert/strict";
import { test } from "node:test";
import { TEMAS } from "../../src/extensiones/temas/catalogo.ts";
import {
    RESTAURAR_COLORES,
    cambioDeColores,
    coloresDeTema,
    leerColores,
    puedeCambiarColores,
    secuenciaColores,
} from "../../src/extensiones/temas/colores.ts";

test("el texto es colors.text y el fondo export.pageBg, directos o por variable", () => {
    assert.deepEqual(
        coloresDeTema({ vars: { a: "b", b: "#112233" }, colors: { text: "#ABCDEF" }, export: { pageBg: "a" } }),
        { texto: "#abcdef", fondo: "#112233" },
    );
    const text = "#abcdef";
    assert.equal(coloresDeTema({ vars: { a: "a" }, colors: { text }, export: { pageBg: "a" } }), undefined);
    assert.equal(coloresDeTema({ vars: { a: 236 }, colors: { text }, export: { pageBg: "a" } }), undefined);
    assert.equal(coloresDeTema({ export: { pageBg: text } }), undefined);
    assert.equal(coloresDeTema({}), undefined);
});

test("cada tema de qode tiene texto y fondo", () => {
    const colores = leerColores();
    assert.equal(colores.size, TEMAS.length);
    assert.deepEqual(colores.get("qode-theme-light"), { texto: "#1d2027", fondo: "#f5f2ea" });
});

const NORD = { texto: "#d8dee9", fondo: "#2e3440" };
const DRACULA = { texto: "#f8f8f2", fondo: "#282a36" };
const COLORES = new Map([
    ["nord", NORD],
    ["dracula", DRACULA],
]);

test("las secuencias cambian y restauran el texto y el fondo juntos", () => {
    assert.equal(secuenciaColores(NORD), "\x1b]10;#d8dee9\x1b\\\x1b]11;#2e3440\x1b\\");
    assert.equal(RESTAURAR_COLORES, "\x1b]110\x1b\\\x1b]111\x1b\\");
});

test("pone los colores de un tema de qode y no los repite", () => {
    assert.deepEqual(cambioDeColores(undefined, "nord", COLORES), {
        secuencia: secuenciaColores(NORD),
        puestos: NORD,
    });
    assert.equal(cambioDeColores(NORD, "nord", COLORES), undefined);
    assert.equal(cambioDeColores(NORD, "dracula", COLORES)?.secuencia, secuenciaColores(DRACULA));
});

test("con otro tema restaura los colores solo si qode los había cambiado", () => {
    for (const tema of ["system", "dark", "light", "mio", undefined]) {
        assert.equal(cambioDeColores(undefined, tema, COLORES), undefined);
        assert.deepEqual(cambioDeColores(NORD, tema, COLORES), {
            secuencia: RESTAURAR_COLORES,
            puestos: undefined,
        });
    }
});

test("solo cambia los colores si Pi no sigue a la terminal", () => {
    assert.equal(puedeCambiarColores("nord", false), true);
    assert.equal(puedeCambiarColores("mio", false), true);
    for (const ajuste of [undefined, "system", "catppuccin-latte/catppuccin-mocha"]) {
        assert.equal(puedeCambiarColores(ajuste, false), false, String(ajuste));
        assert.equal(puedeCambiarColores(ajuste, true), true, String(ajuste));
    }
});
