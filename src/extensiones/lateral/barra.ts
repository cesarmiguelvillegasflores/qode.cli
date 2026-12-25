import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { nombreDeTecla } from "../../comun/atajos.ts";
import { dibujarPuntos } from "../../comun/puntos.ts";
import type { Trazo } from "../../comun/puntos.ts";
import { ICONOS } from "./iconos.ts";
import { TECLAS } from "./paneles.ts";
import { textos } from "./textos.ts";
import type { Panel } from "./paneles.ts";

// Los iconos miden 6 columnas, con dos libres a cada lado.
export const ANCHO_BARRA = 10;

export function dibujarIcono(panel: Panel, trazo: Trazo): string[] {
    return dibujarPuntos(ICONOS[panel].map((fila) => [...fila].map((pixel) => pixel === "#")), trazo);
}

interface Barra {
    lineas: string[];
    botones: { panel: Panel; fila: number; alto: number }[];
}

/**
 * La barra con los paneles que no están desplegados, sin bordes ni fondo: el icono
 * de cada uno y su atajo debajo. El resto de su alto, hasta abajo, queda vacío. Si
 * no caben, se juntan, y si ni así, cada icono deja su sitio al nombre del panel.
 */
export function dibujarBarra(paneles: readonly Panel[], alto: number, trazo: Trazo, theme: Theme): Barra {
    const nombres = textos().paneles;
    const conIcono = (panel: Panel) => dibujarIcono(panel, trazo);
    const conNombre = (panel: Panel) => [nombres[panel]];
    const formas = [
        () => apilar(paneles, conIcono, 1, theme),
        () => apilar(paneles, conIcono, 0, theme),
        () => apilar(paneles, conNombre, 1, theme),
    ];
    for (const forma of formas) {
        const barra = forma();
        if (barra.lineas.length <= alto) {
            return barra;
        }
    }
    return apilar(paneles, conNombre, 0, theme);
}

function apilar(
    paneles: readonly Panel[],
    dibujo: (panel: Panel) => string[],
    separacion: number,
    theme: Theme,
): Barra {
    const lineas: string[] = [];
    const botones: Barra["botones"] = [];
    const agregar = (texto = "") => {
        const libre = ANCHO_BARRA - visibleWidth(texto);
        const izquierda = Math.floor(libre / 2);
        lineas.push(" ".repeat(izquierda) + texto + " ".repeat(libre - izquierda));
    };
    for (const panel of paneles) {
        for (let i = 0; i < separacion && lineas.length > 0; i++) {
            agregar();
        }
        const fila = lineas.length;
        dibujo(panel).forEach((linea) => agregar(theme.fg("accent", linea)));
        agregar(theme.fg("muted", nombreDeTecla(TECLAS[panel])));
        botones.push({ panel, fila, alto: lineas.length - fila });
    }
    return { lineas, botones };
}
