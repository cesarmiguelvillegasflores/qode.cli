import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { trim } from "../../shared/text.ts";
import { onBothSides } from "./line.ts";

export type Action = "edit" | "inItsOwn" | "explain" | "lazygit";

export interface Button {
    action: Action;
    // La tecla y lo que hace.
    text: string;
}

// Dónde quedó un botón, en columnas del pie; `hasta` no entra.
export interface PlacedButton {
    action: Action;
    from: number;
    upTo: number;
}

/** Los botones que quepan, la ayuda recortada y, a la derecha, la posición. */
export function drawFooter(
    theme: Theme,
    buttons: readonly Button[],
    help: string,
    position: string,
    width: number,
): { line: string; placedItems: PlacedButton[] } {
    const placedItems: PlacedButton[] = [];
    let line = "";
    let busy = 0;
    for (const { action, text } of buttons) {
        const button = ` ${text} `;
        const upTo = busy + visibleWidth(button);
        if (upTo + position.length + 2 > width) {
            break;
        }
        placedItems.push({ action, from: busy, upTo });
        line += `${theme.bg("selectedBg", theme.fg("accent", theme.bold(button)))} `;
        busy = upTo + 1;
    }
    if (busy > 0) {
        line += " ";
        busy++;
    }
    const spot = Math.max(0, width - position.length - 2 - busy);
    return {
        line: onBothSides(line + theme.fg("dim", trim(help, spot, "end")), theme.fg("dim", position), width),
        placedItems,
    };
}
