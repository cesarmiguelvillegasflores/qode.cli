import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";

const MARKER = "■";

/**
 * The top edge of a box (╭─ ■ TITLE ──── datum ─╮), with the title and, in the right corner, a
 * datum or a shortcut. Both are painted, and the datum is dropped if it does not fit.
 */
export function titledBorder(
    theme: Theme,
    border: (text: string) => string,
    width: number,
    title: string,
    datum?: string,
) {
    const header = ` ${theme.fg("accent", MARKER)} ${title} `;
    const isFree = width - 4 - visibleWidth(header);
    if (isFree < 0) {
        return border(`╭${"─".repeat(Math.max(0, width - 2))}╮`);
    }
    const corner = datum === undefined || visibleWidth(datum) + 2 > isFree ? "" : ` ${datum} `;
    return `${border("╭─")}${header}${border("─".repeat(isFree - visibleWidth(corner)))}${corner}${border("─╮")}`;
}
