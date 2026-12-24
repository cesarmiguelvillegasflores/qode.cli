import assert from "node:assert/strict";
import { test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { vestirBorde } from "../../src/extensiones/chat/borde.ts";

const sgr = (codigo: number) => (t: string) => `\x1b[${codigo}m${t}\x1b[39m`;
const tenue = (t: string) => `\x1b[2m${t}\x1b[22m`;
const NIVELES: Record<string, (t: string) => string> = {
    off: sgr(90),
    minimal: sgr(37),
    medium: sgr(34),
    high: sgr(31),
};
const tema = {
    getThinkingBorderColor: (nivel: string) => NIVELES[nivel],
    // El mismo que el de un nivel, como puede pasar en un tema.
    getBashModeBorderColor: () => NIVELES.high,
};
const conTema = (cambios: object = {}) => () => ({ ...tema, ...cambios }) as unknown as Theme;
const editorCon = (texto = "") => {
    const editor = {
        texto,
        borderColor: sgr(34),
        getText: () => editor.texto,
    };
    return editor as typeof editor & EditorComponent;
};

test("el borde no cambia con el nivel de razonamiento, solo con el modo bash", () => {
    const editor = editorCon("hola");
    const deshacer = vestirBorde(editor, conTema());
    for (const nivel of ["high", "off", "medium", "high"]) {
        editor.borderColor = NIVELES[nivel]!;
        assert.equal(editor.borderColor("─"), tenue(sgr(34)("─")), nivel);
    }
    editor.texto = " !ls";
    assert.equal(editor.borderColor("─"), tenue(sgr(31)("─")));
    // Al soltarlo vuelve a tener el que puso Pi.
    deshacer();
    assert.equal(editor.borderColor("─"), sgr(31)("─"));
});

test("no atenúa un color ya suave ni el del tema claro de qode", () => {
    const suave = editorCon();
    vestirBorde(suave, conTema({ getThinkingBorderColor: () => sgr(90) }));
    assert.equal(suave.borderColor("─"), sgr(90)("─"));
    const claro = editorCon();
    vestirBorde(claro, conTema({ name: "qode-theme-light" }));
    assert.equal(claro.borderColor("─"), sgr(34)("─"));
});
