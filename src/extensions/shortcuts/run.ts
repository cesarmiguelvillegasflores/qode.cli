import type { EditorComponent, TUI } from "@earendil-works/pi-tui";
import type { Shortcut } from "./catalog.ts";

const MODIFIERS: Record<string, number> = { shift: 1, alt: 2, ctrl: 4, super: 8 };

// What changes of each key in its sequence: number and ending.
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

// What a terminal with the Kitty protocol sends on pressing a key written as in pi
// ("ctrl+left"). Pi understands it on any terminal.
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

// Does the same as pressing the key: it goes the way of the terminal's keys, because some are
// handled by pi, others by the editor and others by the extensions.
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
    // It only works at the start of the message. With the editor empty it is typed, so the
    // autocomplete opens.
    const draft = editor.getExpandedText?.() ?? editor.getText();
    if (draft === "") {
        [...writing].forEach(press);
    } else {
        editor.setText(writing + draft);
        tui.requestRender();
    }
}
