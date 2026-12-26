import assert from "node:assert/strict";
import { test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { dressBorder } from "../../src/extensions/chat/border.ts";

const sgr = (code: number) => (t: string) => `\x1b[${code}m${t}\x1b[39m`;
const faint = (t: string) => `\x1b[2m${t}\x1b[22m`;
const LEVELS: Record<string, (t: string) => string> = {
    off: sgr(90),
    minimal: sgr(37),
    medium: sgr(34),
    high: sgr(31),
};
const topic = {
    getThinkingBorderColor: (level: string) => LEVELS[level],
    // El mismo que el de un nivel, como puede pasar en un tema.
    getBashModeBorderColor: () => LEVELS.high,
};
const withTheme = (changes: object = {}) => () => ({ ...topic, ...changes }) as unknown as Theme;
const editorWith = (text = "") => {
    const editor = {
        text,
        borderColor: sgr(34),
        getText: () => editor.text,
    };
    return editor as typeof editor & EditorComponent;
};

test("el borde no cambia con el nivel de razonamiento, solo con el modo bash", () => {
    const editor = editorWith("hola");
    const undo = dressBorder(editor, withTheme());
    for (const level of ["high", "off", "medium", "high"]) {
        editor.borderColor = LEVELS[level]!;
        assert.equal(editor.borderColor("─"), faint(sgr(34)("─")), level);
    }
    editor.text = " !ls";
    assert.equal(editor.borderColor("─"), faint(sgr(31)("─")));
    // Al soltarlo vuelve a tener el que puso Pi.
    undo();
    assert.equal(editor.borderColor("─"), sgr(31)("─"));
});

test("no atenúa un color ya suave ni el del tema claro de qode", () => {
    const soft = editorWith();
    dressBorder(soft, withTheme({ getThinkingBorderColor: () => sgr(90) }));
    assert.equal(soft.borderColor("─"), sgr(90)("─"));
    const light = editorWith();
    dressBorder(light, withTheme({ name: "qode-theme-light" }));
    assert.equal(light.borderColor("─"), sgr(34)("─"));
});
