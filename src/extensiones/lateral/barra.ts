import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { nombreDeTecla } from "../../comun/atajos.ts";
import { dibujarPuntos } from "../../comun/puntos.ts";
import type { Trazo } from "../../comun/puntos.ts";
import { ICONOS } from "./iconos.ts";
import { TECLAS } from "./paneles.ts";
import type { Panel } from "./paneles.ts";

export const ANCHO_BARRA = 12;
const INTERIOR_BARRA = ANCHO_BARRA - 2;

export function dibujarIcono(panel: Panel, trazo: Trazo): string[] {
    return dibujarPuntos(ICONOS[panel].map((fila) => [...fila].map((pixel) => pixel === "#")), trazo);
}

/**
 * La barra con los paneles contraídos, de `alto` filas: el icono de cada uno y su
 * atajo debajo.
 */
export function dibujarBarra(
    paneles: readonly Panel[],
    alto: number,
    trazo: Trazo,
    theme: Theme,
    borde: (texto: string) => string,
) {
    const lineas = [borde(`╭${"─".repeat(INTERIOR_BARRA)}╮`)];
    const botones: { panel: Panel; fila: number; alto: number }[] = [];
    const agregar = (texto = "") => {
        const libre = INTERIOR_BARRA - visibleWidth(texto);
        const izquierda = Math.floor(libre / 2);
        lineas.push(
            borde("│") + " ".repeat(izquierda) + texto + " ".repeat(libre - izquierda) + borde("│"),
        );
    };
    for (const panel of paneles) {
        if (lineas.length > 1) {
            agregar();
        }
        const fila = lineas.length;
        dibujarIcono(panel, trazo).forEach((linea) => agregar(theme.fg("accent", linea)));
        agregar(theme.fg("muted", nombreDeTecla(TECLAS[panel])));
        botones.push({ panel, fila, alto: lineas.length - fila });
    }
    while (lineas.length < alto - 1) {
        agregar();
    }
    lineas.push(borde(`╰${"─".repeat(INTERIOR_BARRA)}╯`));
    return { lineas, botones };
}
