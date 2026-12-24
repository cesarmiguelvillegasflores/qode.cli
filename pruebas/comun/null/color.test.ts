import assert from "node:assert/strict";
import { test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { Container } from "@earendil-works/pi-tui";
import type { TUI } from "@earendil-works/pi-tui";
import { pintarNull } from "../../../src/comun/null/color.ts";

const tema = (name: string) =>
    ({ name, fg: (color: string, texto: string) => `${color}:${texto}` }) as unknown as Theme;

function tuiCon(editor: object) {
    const contenedor = new Container();
    contenedor.children.push(editor as never);
    return { children: [contenedor] } as unknown as TUI;
}

test("con los temas de qode, null sigue al borde del chat aunque cambie", () => {
    const editor = {
        actionHandlers: new Map(),
        onSubmit() {},
        borderColor: (texto: string) => `medio:${texto}`,
    };
    const tui = tuiCon(editor);
    for (const nombre of ["qode-theme-dark", "qode-theme-light"]) {
        editor.borderColor = (texto) => `medio:${texto}`;
        assert.equal(pintarNull(tui, tema(nombre), "x"), "medio:x");
        editor.borderColor = (texto) => `alto:${texto}`;
        assert.equal(pintarNull(tui, tema(nombre), "x"), "alto:x");
    }
    assert.equal(pintarNull(tui, tema("nord"), "x"), "accent:x");
});

test("sin editor usa el borde del tema", () => {
    assert.equal(pintarNull(tuiCon({}), tema("qode-theme-dark"), "x"), "border:x");
});
