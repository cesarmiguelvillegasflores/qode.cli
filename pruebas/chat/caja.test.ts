import assert from "node:assert/strict";
import { test } from "node:test";
import { CustomEditor } from "@earendil-works/pi-coding-agent";
import { setKeybindings, visibleWidth } from "@earendil-works/pi-tui";
import type { EditorComponent, TUI, TuiMouseEvent } from "@earendil-works/pi-tui";
import { encajar, ponerCaja } from "../../src/extensiones/chat/caja.ts";

// Pi no lo exporta.
const { KeybindingsManager: TeclasDePi } = await import(
    new URL("core/keybindings.js", import.meta.resolve("@earendil-works/pi-coding-agent")).href
);

const plano = (texto: string) => texto;

// El editor de Pi de verdad: la caja depende de cómo dibuja sus rayas.
function crearEditor() {
    const teclas = new TeclasDePi();
    setKeybindings(teclas);
    const tui = { terminal: { rows: 30, columns: 100 }, requestRender() {} } as unknown as TUI;
    const tema = { borderColor: (t: string) => `\x1b[34m${t}\x1b[39m`, selectList: {} };
    return new CustomEditor(tui, tema as never, teclas);
}

const limpio = (linea: string) => linea.replace(/\x1b(?:\[[\d;]*m|_[^\x07]*\x07)/g, "");

test("cierra el editor de Pi por los cuatro lados, sin pasarse del ancho", () => {
    const editor = crearEditor();
    ponerCaja(editor);
    for (const texto of ["", "hola", "───", "ñ字".repeat(80), "a\n".repeat(20)]) {
        editor.setText(texto);
        for (let ancho = 20; ancho <= 90; ancho++) {
            const lineas = editor.render(ancho);
            assert.ok(lineas.every((linea) => visibleWidth(linea) === ancho), `${ancho}`);
            const [arriba, ...resto] = lineas.map(limpio);
            const abajo = resto.pop()!;
            assert.match(arriba!, /^╭─.*─╮$/);
            assert.match(abajo, /^╰─.*─╯$/);
            assert.ok(resto.length > 0 && resto.every((linea) => /^│ .* │$/.test(linea)));
        }
    }
    // Con texto de más, Pi avisa en el borde.
    editor.setText("a\n".repeat(20));
    assert.match(limpio(editor.render(60)[0]!), /↑ \d+ more/);
});

test("el borde es del color del editor en cada momento", () => {
    const editor = crearEditor();
    ponerCaja(editor);
    assert.ok(editor.render(40)[0]!.startsWith("\x1b[34m╭─"));
    editor.borderColor = (t) => `\x1b[31m${t}\x1b[39m`;
    assert.ok(editor.render(40)[1]!.startsWith("\x1b[31m│"));
});

test("las sugerencias salen debajo de la caja", () => {
    assert.deepEqual(encajar(["────", "/s  ", "────", "→ a ", "  b "], plano), [
        "╭──────╮",
        "│ /s   │",
        "╰──────╯",
        "  → a   ",
        "    b   ",
    ]);
});

test("un clic pone el cursor en la letra pulsada", () => {
    const editor = crearEditor();
    ponerCaja(editor);
    editor.setText("palabra");
    const linea = limpio(editor.render(40)[1]!);
    editor.handleMouse!({ type: "click", button: "left", x: linea.indexOf("b"), y: 1, width: 40, height: 3 } as TuiMouseEvent);
    assert.deepEqual(editor.getCursor(), { line: 0, col: 4 });
});

test("sin ancho o con otro dibujo lo deja como estaba, y se puede quitar", () => {
    const editor = crearEditor();
    const antes = editor.render(40);
    const quitar = ponerCaja(editor);
    assert.match(limpio(editor.render(15)[0]!), /^─{15}$/);
    quitar();
    assert.deepEqual(editor.render(40), antes);

    const propio = { render: (ancho: number) => ["#".repeat(ancho)] } as unknown as EditorComponent;
    ponerCaja(propio);
    assert.deepEqual(propio.render(30), ["#".repeat(30)]);
});
