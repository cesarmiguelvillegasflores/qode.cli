import assert from "node:assert/strict";
import { test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { Container } from "@earendil-works/pi-tui";
import type { TUI } from "@earendil-works/pi-tui";
import { papelesDe, pintarCon } from "../../src/comun/papeles.ts";
import { TEMAS } from "../../src/extensiones/temas/catalogo.ts";

const PROPIOS = ["qode-theme-dark", "qode-theme-light"];
const conBorde = (borde: string) => ({
    actionHandlers: new Map(),
    onSubmit() {},
    borderColor: (texto: string) => `${borde}:${texto}`,
});
function tuiCon(hijo: object) {
    const contenedor = new Container();
    contenedor.children.push(hijo as never);
    return { children: [contenedor] } as unknown as TUI;
}
const tema = (name: string) =>
    ({ name, fg: (color: string, texto: string) => `${color}:${texto}` }) as unknown as Theme;

test("los temas propios de qode existen y separan el logo, las etiquetas y los datos", () => {
    for (const nombre of PROPIOS) {
        assert.ok(TEMAS.some((t) => t.nombre === nombre), nombre);
        const { logo, etiqueta, dato, valor } = papelesDe(nombre);
        assert.deepEqual([logo, etiqueta, dato, valor], ["borde", "muted", "syntaxNumber", "text"]);
    }
});

test("los demás temas comparten el reparto común", () => {
    const comunes = { logo: "accent", etiqueta: "accent", dato: "muted", valor: "muted", costo: "text" };
    const otros = TEMAS.map(({ nombre }) => nombre).filter((nombre) => !PROPIOS.includes(nombre));
    for (const nombre of [...otros, "system", "mio", undefined]) {
        assert.deepEqual(papelesDe(nombre), comunes, nombre);
    }
});

test("pinta con el papel del tema o con el token tal cual", () => {
    const tui = tuiCon(conBorde("medio"));
    assert.equal(pintarCon(tui, tema("nord"), "logo", "x"), "accent:x");
    assert.equal(pintarCon(tui, tema("qode-theme-dark"), "etiqueta", "x"), "muted:x");
    assert.equal(pintarCon(tui, tema("qode-theme-dark"), "accent", "x"), "accent:x");
});

test("con los temas de qode, el logo sigue al borde del chat aunque cambie", () => {
    const editor = conBorde("medio");
    const tui = tuiCon(editor);
    assert.equal(pintarCon(tui, tema("qode-theme-light"), "logo", "x"), "medio:x");
    editor.borderColor = (texto) => `alto:${texto}`;
    assert.equal(pintarCon(tui, tema("qode-theme-light"), "logo", "x"), "alto:x");
    // Sin editor, el borde del tema.
    assert.equal(pintarCon(tuiCon({}), tema("qode-theme-light"), "logo", "x"), "border:x");
});
