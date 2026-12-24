import assert from "node:assert/strict";
import { test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { papelesDe, pintarCon } from "../../src/comun/papeles.ts";
import { TEMAS } from "../../src/extensiones/temas/catalogo.ts";

const PROPIOS = ["qode-theme-dark", "qode-theme-light"];
const tema = (name: string) =>
    ({ name, fg: (color: string, texto: string) => `${color}:${texto}` }) as unknown as Theme;

test("los temas propios de qode existen y separan el logo, las etiquetas y los datos", () => {
    for (const nombre of PROPIOS) {
        assert.ok(TEMAS.some((t) => t.nombre === nombre), nombre);
        const { logo, etiqueta, dato, valor } = papelesDe(nombre);
        assert.deepEqual([logo, etiqueta, dato, valor], ["text", "muted", "syntaxNumber", "text"]);
    }
});

test("los demás temas comparten el reparto común", () => {
    const comunes = { logo: "accent", mascota: "accent", etiqueta: "accent", dato: "muted", valor: "muted", costo: "text" };
    const otros = TEMAS.map(({ nombre }) => nombre).filter((nombre) => !PROPIOS.includes(nombre));
    for (const nombre of [...otros, "system", "mio", undefined]) {
        assert.deepEqual(papelesDe(nombre), comunes, nombre);
    }
});

test("pinta con el papel del tema o con el token tal cual", () => {
    assert.equal(pintarCon(tema("nord"), "logo", "x"), "accent:x");
    assert.equal(pintarCon(tema("qode-theme-dark"), "logo", "x"), "text:x");
    assert.equal(pintarCon(tema("qode-theme-dark"), "accent", "x"), "accent:x");
});
