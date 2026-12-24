import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { buscarContenedor, esEditor } from "./tui.ts";

// Elementos propios de qode.cli cuyo color puede elegir cada tema: los tokens de
// Pi no los distinguen, y una paleta sola los pintaría iguales.
export interface Papeles {
    // El principal: «qode.cli» y null, en cualquier parte. «borde» es el del
    // chat, que cambia con el nivel de razonamiento y el modo bash.
    logo: ThemeColor | "borde";
    // El resumen de la pantalla de inicio.
    etiqueta: ThemeColor;
    dato: ThemeColor;
    valor: ThemeColor;
    // Lo gastado en la sesión, en la barra superior.
    costo: ThemeColor;
}

export type Papel = keyof Papeles;

const COMUNES: Papeles = {
    logo: "accent",
    etiqueta: "accent",
    dato: "muted",
    valor: "muted",
    costo: "text",
};

const QODE: Papeles = {
    logo: "borde",
    etiqueta: "muted",
    dato: "syntaxNumber",
    valor: "text",
    costo: "mdLink",
};

const PROPIOS = new Map<string | undefined, Papeles>([
    ["qode-theme-dark", QODE],
    ["qode-theme-light", { ...QODE, costo: "syntaxNumber" }],
]);

// Atenuado, el borde del chat parece más fino, pero la terminal lo mezcla con el
// fondo: sobre el crema del tema claro queda blanquecino, y con él el logo.
const SIN_ATENUAR = new Set<string | undefined>(["qode-theme-light"]);

export function atenuaElBorde(tema: string | undefined): boolean {
    return !SIN_ATENUAR.has(tema);
}

export function papelesDe(tema: string | undefined): Papeles {
    return PROPIOS.get(tema) ?? COMUNES;
}

/**
 * Pinta con un papel, según el tema, o directamente con un token de Pi. El
 * borde del chat se lee cada vez: quien guarde lo pintado debe comprobarlo.
 */
export function pintarCon(tui: TUI, tema: Theme, color: Papel | ThemeColor, texto: string): string {
    const papeles = papelesDe(tema.name);
    const token = color in papeles ? papeles[color as Papel] : (color as ThemeColor);
    if (token !== "borde") {
        return tema.fg(token, texto);
    }
    // Con un menú abierto, el editor sigue en el contenedor (paneles).
    const editor = buscarContenedor(tui)?.children.find(esEditor);
    return editor?.borderColor?.(texto) ?? tema.fg("border", texto);
}
