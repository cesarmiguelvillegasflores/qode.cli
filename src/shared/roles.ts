import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { findContainer, isEditor } from "./tui.ts";

// Elementos propios de qode.cli cuyo color puede elegir cada tema: los tokens de
// Pi no los distinguen, y una paleta sola los pintaría iguales.
export interface Roles {
    // El principal: «qode.cli» y null, en cualquier parte. «borde» es el del
    // chat, que cambia con el modo bash.
    logo: ThemeColor | "border";
    // El resumen de la pantalla de inicio.
    label: ThemeColor;
    datum: ThemeColor;
    value: ThemeColor;
    // Lo gastado en la sesión, en la barra superior.
    cost: ThemeColor;
}

export type Role = keyof Roles;

const COMMON: Roles = {
    logo: "accent",
    label: "accent",
    datum: "muted",
    value: "muted",
    cost: "text",
};

const QODE: Roles = {
    logo: "border",
    label: "muted",
    datum: "syntaxNumber",
    value: "text",
    cost: "mdLink",
};

const OWN = new Map<string | undefined, Roles>([
    ["qode-theme-dark", QODE],
    ["qode-theme-light", { ...QODE, cost: "syntaxNumber" }],
]);

// Atenuado, el borde del chat parece más fino, pero la terminal lo mezcla con el
// fondo: sobre el crema del tema claro queda blanquecino, y con él el logo.
const UNDIMMED = new Set<string | undefined>(["qode-theme-light"]);

export function dimsBorder(topic: string | undefined): boolean {
    return !UNDIMMED.has(topic);
}

export function rolesOf(topic: string | undefined): Roles {
    return OWN.get(topic) ?? COMMON;
}

/**
 * Pinta con un papel, según el tema, o directamente con un token de Pi. El
 * borde del chat se lee cada vez: quien guarde lo pintado debe comprobarlo.
 */
export function paintWith(tui: TUI, topic: Theme, color: Role | ThemeColor, text: string): string {
    const roles = rolesOf(topic.name);
    const token = color in roles ? roles[color as Role] : (color as ThemeColor);
    if (token !== "border") {
        return topic.fg(token, text);
    }
    // Con un menú abierto, el editor sigue en el contenedor (paneles).
    const editor = findContainer(tui)?.children.find(isEditor);
    return editor?.borderColor?.(text) ?? topic.fg("border", text);
}
