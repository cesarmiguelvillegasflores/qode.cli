import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";

// Columnas del panel, con sus bordes; las libres entre cada borde y el texto, y las
// que quedan dentro.
export const ANCHO = 52;
const PADDING = 2;
export const INTERIOR = ANCHO - 2 - 2 * PADDING;

// Una línea ya pintada de `INTERIOR` columnas como mucho.
export type Linea = string;

const MARCA = "■";

/**
 * Un panel con el título en el borde de arriba, como el del chat, y en su esquina
 * derecha su atajo, si tiene. Los dos van pintados y tienen que caber. `aire` son
 * las filas libres encima y debajo del contenido.
 */
export function encuadrar(
    theme: Theme,
    borde: (texto: string) => string,
    titulo: string,
    atajo: string | undefined,
    lineas: readonly Linea[],
    aire: number,
): string[] {
    const cabecera = ` ${theme.fg("accent", MARCA)} ${titulo} `;
    const esquina = atajo === undefined ? "" : ` ${atajo} `;
    const rayas = Math.max(0, ANCHO - 4 - visibleWidth(cabecera) - visibleWidth(esquina));
    const lado = " ".repeat(PADDING);
    const libres = Array<Linea>(aire).fill("");
    return [
        `${borde("╭─")}${cabecera}${borde("─".repeat(rayas))}${esquina}${borde("─╮")}`,
        ...[...libres, ...lineas, ...libres].map((linea) => {
            const relleno = " ".repeat(Math.max(0, INTERIOR - visibleWidth(linea)));
            return `${borde("│")}${lado}${linea}${relleno}${lado}${borde("│")}`;
        }),
        borde(`╰${"─".repeat(ANCHO - 2)}╯`),
    ];
}
