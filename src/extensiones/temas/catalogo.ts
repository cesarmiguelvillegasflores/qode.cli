import { join } from "node:path";
import { textos } from "./textos.ts";

// Carpeta con un JSON de Pi por tema; Pi la carga desde `resources_discover`.
export const CARPETA_PALETAS = join(import.meta.dirname, "paletas");

// Tema integrado de Pi que toma los colores de la terminal.
export const SISTEMA = "system";

export interface Tema {
    nombre: string;
    titulo: string;
}

// En el orden en que aparecen en /theme, después de system.
export const TEMAS: readonly Tema[] = [
    { nombre: "qode-theme-dark", titulo: "Qode Theme Dark" },
    { nombre: "qode-theme-light", titulo: "Qode Theme Light" },
    { nombre: "catppuccin-mocha", titulo: "Catppuccin Mocha" },
    { nombre: "catppuccin-macchiato", titulo: "Catppuccin Macchiato" },
    { nombre: "catppuccin-frappe", titulo: "Catppuccin Frappé" },
    { nombre: "catppuccin-latte", titulo: "Catppuccin Latte" },
    { nombre: "tokyo-night", titulo: "Tokyo Night" },
    { nombre: "everforest", titulo: "Everforest" },
    { nombre: "rose-pine", titulo: "Rosé Pine" },
    { nombre: "dracula", titulo: "Dracula" },
    { nombre: "gruvbox", titulo: "Gruvbox" },
    { nombre: "nord", titulo: "Nord" },
    { nombre: "one-dark", titulo: "One Dark" },
    { nombre: "kanagawa", titulo: "Kanagawa" },
];

const TITULOS = new Map(TEMAS.map(({ nombre, titulo }) => [nombre, titulo]));

export function tituloDe(nombre: string): string {
    if (nombre === SISTEMA) {
        return textos().sistema;
    }
    return TITULOS.get(nombre) ?? nombre;
}

// system primero, luego los de qode en su orden y al final el resto (los de
// Pi y los del usuario) por nombre. Solo los que Pi tiene cargados.
export function ordenarTemas(disponibles: readonly string[]): string[] {
    const hay = new Set(disponibles);
    const propios = [SISTEMA, ...TEMAS.map(({ nombre }) => nombre)];
    const resto = [...hay]
        .filter((nombre) => !propios.includes(nombre))
        .sort((a, b) => a.localeCompare(b));
    return [...propios.filter((nombre) => hay.has(nombre)), ...resto];
}
