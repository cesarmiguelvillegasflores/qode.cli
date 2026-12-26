import type { EditorComponent, TUI } from "@earendil-works/pi-tui";
import type { Shortcut } from "./catalog.ts";

const MODIFIERS: Record<string, number> = { shift: 1, alt: 2, ctrl: 4, super: 8 };

// Lo que cambia de cada tecla en su secuencia: número y final.
const SEQUENCES: Record<string, [num: number, end: string]> = {
    escape: [27, "u"],
    esc: [27, "u"],
    tab: [9, "u"],
    enter: [13, "u"],
    return: [13, "u"],
    space: [32, "u"],
    backspace: [127, "u"],
    up: [1, "A"],
    down: [1, "B"],
    right: [1, "C"],
    left: [1, "D"],
    home: [1, "H"],
    end: [1, "F"],
    insert: [2, "~"],
    delete: [3, "~"],
    pageup: [5, "~"],
    pagedown: [6, "~"],
    ...Object.fromEntries(
        [11, 12, 13, 14, 15, 17, 18, 19, 20, 21, 23, 24].map(
            (num, i) => [`f${i + 1}`, [num, "~"]] as const,
        ),
    ),
};

// Lo que envía una terminal con el protocolo de Kitty al pulsar una tecla
// escrita como en Pi («ctrl+left»). Pi lo entiende en cualquier terminal.
export function sequenceOf(key: string) {
    const [, prefix = "", base = ""] =
        /^((?:(?:shift|alt|ctrl|super)\+)*)(.+)$/.exec(key.toLowerCase()) ?? [];
    const sumValue = prefix
        .split("+")
        .reduce((total, name) => total + (MODIFIERS[name] ?? 0), 0);
    const [num, end] =
        SEQUENCES[base] ?? (base.length === 1 ? [base.charCodeAt(0), "u"] : []);
    return num === undefined ? undefined : `\x1b[${num};${sumValue + 1}${end}`;
}

// Hace lo mismo que pulsar la tecla: pasa por el camino de las teclas de la
// terminal, porque unas las atiende Pi, otras el editor y otras las extensiones.
export function execute({ keys, writing }: Shortcut, tui: TUI, editor: EditorComponent) {
    const { handleTerminalInput } = tui as unknown as {
        handleTerminalInput(data: string): void;
    };
    const press = (data: string) => handleTerminalInput.call(tui, data);
    if (writing === undefined) {
        const sequence = keys.map(sequenceOf).find((s) => s !== undefined);
        if (sequence !== undefined) {
            press(sequence);
        }
        return;
    }
    // Solo sirve al principio del mensaje. Con el editor vacío se teclea, para
    // que se abra el autocompletado.
    const draft = editor.getExpandedText?.() ?? editor.getText();
    if (draft === "") {
        [...writing].forEach(press);
    } else {
        editor.setText(writing + draft);
        tui.requestRender();
    }
}
