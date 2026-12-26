import { mixColors } from "@earendil-works/pi-tui";
import type { Color } from "@earendil-works/pi-tui";

// Stops of the bars' gradient, from empty (0) to full (1): blue, yellow around 60% and red at
// the end, taken from the active theme.
export const STOPS = [
    [0, "mdLink"],
    [0.6, "warning"],
    [1, "error"],
] as const;

export type StopToken = (typeof STOPS)[number][1];

/** The color at point `t` (0 to 1), mixed in OKLCH between two stops. */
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
