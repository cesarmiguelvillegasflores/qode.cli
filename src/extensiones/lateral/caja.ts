import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";

// Columnas del panel, con sus bordes; las libres entre cada borde y el texto, y las
// que quedan dentro.
export const ANCHO = 52;
const PADDING = 1;
export const INTERIOR = ANCHO - 2 - 2 * PADDING;

// Una línea ya pintada de `INTERIOR` columnas como mucho.
export type Linea = string;

const MARCA = "■";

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
    const cabecera = ` ${theme.fg("accent", MARCA)} ${titulo} `;
    const esquina = dato === undefined ? "" : ` ${dato} `;
    const rayas = Math.max(0, ANCHO - 4 - visibleWidth(cabecera) - visibleWidth(esquina));
    const lado = " ".repeat(PADDING);
    return [
        `${borde("╭─")}${cabecera}${borde("─".repeat(rayas))}${esquina}${borde("─╮")}`,
        ...lineas.map((linea) => {
            const relleno = " ".repeat(Math.max(0, INTERIOR - visibleWidth(linea)));
            return `${borde("│")}${lado}${linea}${relleno}${lado}${borde("│")}`;
        }),
        borde(`╰${"─".repeat(ANCHO - 2)}╯`),
    ];
}
