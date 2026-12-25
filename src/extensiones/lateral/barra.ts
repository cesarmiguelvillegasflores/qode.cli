import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { nombreDeTecla } from "../../comun/atajos.ts";
import { dibujarPuntos } from "../../comun/puntos.ts";
import type { Trazo } from "../../comun/puntos.ts";
import { ICONOS } from "./iconos.ts";
import { TECLAS } from "./paneles.ts";
import type { Panel } from "./paneles.ts";

// Los iconos miden 8 columnas como mucho, con una libre a cada lado.
export const ANCHO_BARRA = 10;

export function dibujarIcono(panel: Panel, trazo: Trazo): string[] {
    return dibujarPuntos(ICONOS[panel].map((fila) => [...fila].map((pixel) => pixel === "#")), trazo);
}

/**
 * La barra con los paneles contraídos, sin bordes ni fondo: el icono de cada uno
 * y su atajo debajo. El resto de su alto, hasta abajo, queda vacío.
 */
export function dibujarBarra(paneles: readonly Panel[], trazo: Trazo, theme: Theme) {
    const lineas: string[] = [];
    const botones: { panel: Panel; fila: number; alto: number }[] = [];
    const agregar = (texto = "") => {
        const libre = ANCHO_BARRA - visibleWidth(texto);
        const izquierda = Math.floor(libre / 2);
        lineas.push(" ".repeat(izquierda) + texto + " ".repeat(libre - izquierda));
    };
    for (const panel of paneles) {
        if (lineas.length > 0) {
            agregar();
        }
        const fila = lineas.length;
        dibujarIcono(panel, trazo).forEach((linea) => agregar(theme.fg("accent", linea)));
        agregar(theme.fg("muted", nombreDeTecla(TECLAS[panel])));
        botones.push({ panel, fila, alto: lineas.length - fila });
    }
    return { lineas, botones };
}
