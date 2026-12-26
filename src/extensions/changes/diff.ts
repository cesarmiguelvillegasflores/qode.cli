import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";

export interface DiffLine {
    kind: "chunk" | "more" | "less" | "equal" | "notice";
    // The one in the new file or, for deleted lines, in the old one.
    num?: number;
    text: string;
}

export const COLORS: Record<DiffLine["kind"], ThemeColor> = {
    chunk: "accent",
    more: "toolDiffAdded",
    less: "toolDiffRemoved",
    equal: "toolDiffContext",
    notice: "dim",
};

export const BACKGROUNDS: Partial<Record<DiffLine["kind"], Parameters<Theme["bg"]>[0]>> = {
    more: "toolSuccessBg",
    less: "toolErrorBg",
};

const segmenter = new Intl.Segmenter();

// Numbers the lines of a git diff, which starts at the first chunk. Not escaped.
export function readLines(diff: readonly string[]): DiffLine[] {
    let before = 0;
    let now = 0;
    return diff.map((line): DiffLine => {
        const chunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/s.exec(line);
        if (chunk) {
            before = Number(chunk[1]);
            now = Number(chunk[2]);
            // The function's name, if git found it.
            return { kind: "chunk", text: clear(chunk[3]!.trim()) };
        }
        const text = clear(line.slice(1));
        switch (line[0]) {
            case "+":
                return { kind: "more", num: now++, text };
            case "-":
                return { kind: "less", num: before++, text };
            case "\\":
                return { kind: "notice", text };
            default:
                before++;
                return { kind: "equal", num: now++, text };
        }
    });
}

// The trailing carriage return comes from Windows files. Any other would split the line in two
// when joined.
function clear(text: string) {
    return text.replace(/\r$/, "").replace(/\r/g, "␍");
}

// Splits a colorless text into rows of `width` columns, losing nothing.
export function split(text: string, width: number): string[] {
    if (visibleWidth(text) <= width) {
        return [text];
    }
    const rows: string[] = [];
    let row = "";
    let busy = 0;
    for (const { segment } of segmenter.segment(text)) {
        const measures = visibleWidth(segment);
        if (busy + measures > width && row !== "") {
            rows.push(row);
            row = "";
            busy = 0;
        }
        row += segment;
        busy += measures;
    }
    return [...rows, row];
}
