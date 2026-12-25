import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { bordeConTitulo } from "../../comun/caja.ts";

// Columnas del panel, con sus bordes; las libres entre cada borde y el texto, y las
// que quedan dentro.
export const ANCHO = 52;
const PADDING = 1;
export const INTERIOR = ANCHO - 2 - 2 * PADDING;

// Una línea ya pintada de `INTERIOR` columnas como mucho.
export type Linea = string;

/**
 * Un panel con el título en el borde de arriba, como el del chat, y en su esquina
 * derecha un dato o su atajo, si tiene. Los dos van pintados y tienen que caber.
 */
export function encuadrar(
    theme: Theme,
    borde: (texto: string) => string,
    titulo: string,
    dato: string | undefined,
    lineas: readonly Linea[],
): string[] {
    const lado = " ".repeat(PADDING);
    return [
        bordeConTitulo(theme, borde, ANCHO, titulo, dato),
        ...lineas.map((linea) => {
            const relleno = " ".repeat(Math.max(0, INTERIOR - visibleWidth(linea)));
            return `${borde("│")}${lado}${linea}${relleno}${lado}${borde("│")}`;
        }),
        borde(`╰${"─".repeat(ANCHO - 2)}╯`),
    ];
}
