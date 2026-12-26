import assert from "node:assert/strict";
import { homedir } from "node:os";
import { join, sep } from "node:path";
import { test } from "node:test";
import { CustomEditor } from "@earendil-works/pi-coding-agent";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { ESTADO_MODO } from "../../src/shared/mode.ts";
import { lineaDelPie, quitarCarpetaDelBorde } from "../../src/extensions/chat/footer.ts";

const CWD = join(homedir(), "proyecto");

// Un editor de otra extensión que añade algo al borde de Pi.
function editorCon(etiqueta: string) {
    const editor = Object.create(CustomEditor.prototype);
    editor.borderColor = (t: string) => t;
    editor.renderTopBorder = (ancho: number) => "─".repeat(ancho - etiqueta.length) + etiqueta;
    return editor as EditorComponent & { renderTopBorder(ancho: number, ocultas: number): string };
}

test("bajo el chat solo quedan los estados de otras extensiones", () => {
    assert.equal(lineaDelPie(new Map(), 40), "");
    assert.match(lineaDelPie(new Map([["b", "dos\nlíneas"], ["a", "uno"]]), 40), /^uno dos líneas/);
});

test("el modo va lo primero, aunque no quepa lo demás", () => {
    const estados = new Map([["a", "uno"], [ESTADO_MODO, "plan"]]);
    assert.equal(lineaDelPie(estados, 40), "plan  uno");
    assert.match(lineaDelPie(estados, 8), /^plan/);
});

test("quita del borde la carpeta, que ya está en la barra, y se puede deshacer", () => {
    const editor = editorCon(` ~${sep}proyecto (main) ─`);
    const deshacer = quitarCarpetaDelBorde(editor, CWD);
    assert.equal(editor.renderTopBorder(40, 0), "─".repeat(40));
    deshacer();
    assert.match(editor.renderTopBorder(40, 0), /proyecto/);
});

test("respeta lo demás que otra extensión ponga en el borde", () => {
    const editor = editorCon(" NORMAL ─");
    quitarCarpetaDelBorde(editor, CWD);
    assert.match(editor.renderTopBorder(40, 0), /NORMAL/);
});
