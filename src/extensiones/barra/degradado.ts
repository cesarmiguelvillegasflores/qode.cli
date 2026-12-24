import { mixColors } from "@earendil-works/pi-tui";
import type { Color } from "@earendil-works/pi-tui";

// Puntos del degradado de las barras, del vacío (0) al lleno (1): azul,
// amarillo hacia el 60 % y rojo al final, tomados del tema activo.
export const PARADAS = [
    [0, "mdLink"],
    [0.6, "warning"],
    [1, "error"],
] as const;

export type TokenDeParada = (typeof PARADAS)[number][1];

/** El color en el punto `t` (de 0 a 1), mezclado en OKLCH entre dos paradas. */
export function colorEnDegradado(colores: Record<TokenDeParada, Color>, t: number): Color {
    const punto = Math.min(1, Math.max(0, t));
    for (let i = 1; i < PARADAS.length; i++) {
        const [desde, tokenDesde] = PARADAS[i - 1]!;
        const [hasta, tokenHasta] = PARADAS[i]!;
        if (punto <= hasta) {
            return mixColors(colores[tokenDesde], colores[tokenHasta], (punto - desde) / (hasta - desde), "oklch");
        }
    }
    return colores.error;
}
