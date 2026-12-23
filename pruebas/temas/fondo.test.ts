import assert from "node:assert/strict";
import { test } from "node:test";
import { fondoDeTema } from "../../src/comun/tema.ts";
import { TEMAS } from "../../src/extensiones/temas/catalogo.ts";
import {
    RESTAURAR_FONDO,
    cambioDeFondo,
    leerFondos,
    puedeCambiarFondo,
    secuenciaFondo,
} from "../../src/extensiones/temas/fondo.ts";

test("el fondo es export.pageBg, directo o por variable", () => {
    assert.equal(fondoDeTema({ export: { pageBg: "#ABCDEF" } }), "#abcdef");
    assert.equal(
        fondoDeTema({ vars: { a: "b", b: "#112233" }, export: { pageBg: "a" } }),
        "#112233",
    );
    assert.equal(fondoDeTema({ vars: { a: "a" }, export: { pageBg: "a" } }), undefined);
    assert.equal(fondoDeTema({ vars: { a: 236 }, export: { pageBg: "a" } }), undefined);
    assert.equal(fondoDeTema({}), undefined);
});

test("cada tema de qode tiene fondo", () => {
    const fondos = leerFondos();
    assert.equal(fondos.size, TEMAS.length);
    assert.equal(fondos.get("catppuccin-mocha"), "#1e1e2e");
});

test("las secuencias son OSC 11 y OSC 111", () => {
    assert.equal(secuenciaFondo("#1e1e2e"), "\x1b]11;#1e1e2e\x1b\\");
    assert.equal(RESTAURAR_FONDO, "\x1b]111\x1b\\");
});

const FONDOS = new Map([
    ["nord", "#2e3440"],
    ["dracula", "#282a36"],
]);

test("pone el fondo de un tema de qode y no lo repite", () => {
    const cambio = cambioDeFondo(undefined, "nord", FONDOS);
    assert.deepEqual(cambio, { secuencia: secuenciaFondo("#2e3440"), puesto: "#2e3440" });
    assert.equal(cambioDeFondo("#2e3440", "nord", FONDOS), undefined);
    assert.equal(
        cambioDeFondo("#2e3440", "dracula", FONDOS)?.secuencia,
        secuenciaFondo("#282a36"),
    );
});

test("con otro tema restaura el fondo solo si qode lo había cambiado", () => {
    for (const tema of ["system", "dark", "light", "mio", undefined]) {
        assert.equal(cambioDeFondo(undefined, tema, FONDOS), undefined);
        assert.deepEqual(cambioDeFondo("#2e3440", tema, FONDOS), {
            secuencia: RESTAURAR_FONDO,
            puesto: undefined,
        });
    }
});

test("solo cambia el fondo si Pi no sigue a la terminal", () => {
    assert.equal(puedeCambiarFondo("nord", false), true);
    assert.equal(puedeCambiarFondo("mio", false), true);
    for (const ajuste of [undefined, "system", "catppuccin-latte/catppuccin-mocha"]) {
        assert.equal(puedeCambiarFondo(ajuste, false), false, String(ajuste));
        assert.equal(puedeCambiarFondo(ajuste, true), true, String(ajuste));
    }
});
