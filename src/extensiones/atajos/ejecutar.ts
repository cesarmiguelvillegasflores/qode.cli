import type { EditorComponent, TUI } from "@earendil-works/pi-tui";
import type { Atajo } from "./catalogo.ts";

const MODIFICADORES: Record<string, number> = { shift: 1, alt: 2, ctrl: 4, super: 8 };

// Lo que cambia de cada tecla en su secuencia: número y final.
const SECUENCIAS: Record<string, [numero: number, final: string]> = {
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
            (numero, i) => [`f${i + 1}`, [numero, "~"]] as const,
        ),
    ),
};

// Lo que envía una terminal con el protocolo de Kitty al pulsar una tecla
// escrita como en Pi («ctrl+left»). Pi lo entiende en cualquier terminal.
export function secuenciaDe(tecla: string) {
    const [, prefijo = "", base = ""] =
        /^((?:(?:shift|alt|ctrl|super)\+)*)(.+)$/.exec(tecla.toLowerCase()) ?? [];
    const suma = prefijo
        .split("+")
        .reduce((total, nombre) => total + (MODIFICADORES[nombre] ?? 0), 0);
    const [numero, final] =
        SECUENCIAS[base] ?? (base.length === 1 ? [base.charCodeAt(0), "u"] : []);
    return numero === undefined ? undefined : `\x1b[${numero};${suma + 1}${final}`;
}

// Hace lo mismo que pulsar la tecla: pasa por el camino de las teclas de la
// terminal, porque unas las atiende Pi, otras el editor y otras las extensiones.
export function ejecutar({ teclas, escribe }: Atajo, tui: TUI, editor: EditorComponent) {
    const { handleTerminalInput } = tui as unknown as {
        handleTerminalInput(datos: string): void;
    };
    const pulsar = (datos: string) => handleTerminalInput.call(tui, datos);
    if (escribe === undefined) {
        const secuencia = teclas.map(secuenciaDe).find((s) => s !== undefined);
        if (secuencia !== undefined) {
            pulsar(secuencia);
        }
        return;
    }
    // Solo sirve al principio del mensaje. Con el editor vacío se teclea, para
    // que se abra el autocompletado.
    const borrador = editor.getExpandedText?.() ?? editor.getText();
    if (borrador === "") {
        [...escribe].forEach(pulsar);
    } else {
        editor.setText(escribe + borrador);
        tui.requestRender();
    }
}
