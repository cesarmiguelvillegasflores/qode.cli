import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";

// Columnas del panel, con sus bordes, y las que quedan dentro.
export const ANCHO = 40;
export const INTERIOR = ANCHO - 4;

// Una línea ya pintada de `INTERIOR` columnas como mucho.
export type Linea = string;

const MARCA = "■";

/**
 * Un panel con el título en el borde de arriba, como el del chat, y en su esquina
 * derecha su atajo, si tiene. Los dos van pintados y tienen que caber.
 */
export function encuadrar(
    theme: Theme,
    borde: (texto: string) => string,
    titulo: string,
    atajo: string | undefined,
    lineas: readonly Linea[],
): string[] {
    const cabecera = ` ${theme.fg("accent", MARCA)} ${titulo} `;
    const esquina = atajo === undefined ? "" : ` ${atajo} `;
    const rayas = Math.max(0, ANCHO - 4 - visibleWidth(cabecera) - visibleWidth(esquina));
    return [
        `${borde("╭─")}${cabecera}${borde("─".repeat(rayas))}${esquina}${borde("─╮")}`,
        ...lineas.map((linea) => {
            const relleno = " ".repeat(Math.max(0, INTERIOR - visibleWidth(linea)));
            return `${borde("│")} ${linea}${relleno} ${borde("│")}`;
        }),
        borde(`╰${"─".repeat(ANCHO - 2)}╯`),
    ];
}
