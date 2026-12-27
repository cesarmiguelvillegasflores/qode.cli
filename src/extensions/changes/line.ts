import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import type { File, ChangeKind } from "../../shared/changes.ts";

// Git's letters.
const LETTERS: Record<ChangeKind, [letter: string, color: ThemeColor]> = {
    modified: ["M", "warning"],
    added: ["A", "success"],
    renamed: ["R", "accent"],
    deleted: ["D", "error"],
};

export function paintType(theme: Theme, { kind }: Pick<File, "kind">) {
    const [letter, color] = LETTERS[kind];
    return theme.fg(color, letter);
}

/** "+3 -1", or nothing if they cannot be counted. */
export function paintCounter(theme: Theme, { more, less, opaque }: Pick<File, "more" | "less" | "opaque">) {
    return opaque
        ? ""
        : `${theme.fg("toolDiffAdded", `+${more}`)} ${theme.fg("toolDiffRemoved", `-${less}`)}`;
}

/** A text on each side; the right one is dropped if it does not fit. */
export function onBothSides(left: string, right: string, width: number) {
    const gap = width - visibleWidth(left) - visibleWidth(right);
    return gap < 1 ? left : left + " ".repeat(gap) + right;
}

/** The text, which already fits, padded to `width`. */
export function adjust(text: string, width: number) {
    return text + " ".repeat(Math.max(0, width - visibleWidth(text)));
}
