import { mixColors } from "@earendil-works/pi-tui";
import type { Color } from "@earendil-works/pi-tui";

// Puntos del degradado de las barras, del vacío (0) al lleno (1): azul,
// amarillo hacia el 60 % y rojo al final, tomados del tema activo.
export const STOPS = [
    [0, "mdLink"],
    [0.6, "warning"],
    [1, "error"],
] as const;

export type StopToken = (typeof STOPS)[number][1];

/** El color en el punto `t` (de 0 a 1), mezclado en OKLCH entre dos paradas. */
export function gradientColor(colors: Record<StopToken, Color>, t: number): Color {
    const dot = Math.min(1, Math.max(0, t));
    for (let i = 1; i < STOPS.length; i++) {
        const [from, tokenFrom] = STOPS[i - 1]!;
        const [upTo, tokenTo] = STOPS[i]!;
        if (dot <= upTo) {
            return mixColors(colors[tokenFrom], colors[tokenTo], (dot - from) / (upTo - from), "oklch");
        }
    }
    return colors.error;
}
