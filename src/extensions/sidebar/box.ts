import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { titledBorder } from "../../shared/box.ts";

// Columnas del panel, con sus bordes; las libres entre cada borde y el texto, y las
// que quedan dentro.
export const WIDTH = 52;
const PADDING = 1;
export const INNER = WIDTH - 2 - 2 * PADDING;

// Una línea ya pintada de `INTERIOR` columnas como mucho.
export type Line = string;

/**
 * Un panel con el título en el borde de arriba, como el del chat, y en su esquina
 * derecha un dato o su atajo, si tiene. Los dos van pintados y tienen que caber.
 */
export function framing(
    theme: Theme,
    border: (text: string) => string,
    title: string,
    datum: string | undefined,
    lines: readonly Line[],
): string[] {
    const side = " ".repeat(PADDING);
    return [
        titledBorder(theme, border, WIDTH, title, datum),
        ...lines.map((line) => {
            const filler = " ".repeat(Math.max(0, INNER - visibleWidth(line)));
            return `${border("│")}${side}${line}${filler}${side}${border("│")}`;
        }),
        border(`╰${"─".repeat(WIDTH - 2)}╯`),
    ];
}
