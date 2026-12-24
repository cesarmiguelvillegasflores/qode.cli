import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";

// Elementos propios de qode.cli cuyo color puede elegir cada tema: los tokens de
// Pi no los distinguen, y una paleta sola los pintaría iguales.
export interface Papeles {
    // «qode.cli», en el inicio y en la barra superior.
    logo: ThemeColor;
    // null, en cualquier parte, o «borde» para que lleve el del chat. Se pinta
    // con pintarNull() (null/color.ts).
    mascota: ThemeColor | "borde";
    // El resumen de la pantalla de inicio.
    etiqueta: ThemeColor;
    dato: ThemeColor;
    valor: ThemeColor;
    // Lo gastado en la sesión, en la barra superior.
    costo: ThemeColor;
}

export type Papel = Exclude<keyof Papeles, "mascota">;

const COMUNES: Papeles = {
    logo: "accent",
    mascota: "accent",
    etiqueta: "accent",
    dato: "muted",
    valor: "muted",
    costo: "text",
};

const QODE: Papeles = {
    logo: "text",
    mascota: "borde",
    etiqueta: "muted",
    dato: "syntaxNumber",
    valor: "text",
    costo: "mdLink",
};

const PROPIOS = new Map<string | undefined, Papeles>([
    ["qode-theme-dark", QODE],
    ["qode-theme-light", { ...QODE, costo: "syntaxNumber" }],
]);

export function papelesDe(tema: string | undefined): Papeles {
    return PROPIOS.get(tema) ?? COMUNES;
}

/** Pinta con un papel, según el tema, o directamente con un token de Pi. */
export function pintarCon(tema: Theme, color: Papel | ThemeColor, texto: string): string {
    const papeles = papelesDe(tema.name);
    return tema.fg(color in papeles ? papeles[color as Papel] : (color as ThemeColor), texto);
}
