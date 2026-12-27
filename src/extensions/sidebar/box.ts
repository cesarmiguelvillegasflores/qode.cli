import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { titledBorder } from "../../shared/box.ts";

// Columns of the panel, with its borders; the free ones between each border and the text, and
// those left inside.
export const WIDTH = 52;
const PADDING = 1;
export const INNER = WIDTH - 2 - 2 * PADDING;

// An already painted line of `INNER` columns at most.
export type Line = string;

/**
 * A panel with the title on the top border, like the chat's, and in its right corner a datum or
 * its shortcut, if it has one. Both are painted and have to fit.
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
