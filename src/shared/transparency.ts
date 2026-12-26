import { compositeTuiLine, sliceByColumn, stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";

// Pi composes each overlay as an opaque rectangle: even its spaces cover what is below with the
// terminal's background. Marked lines are composed cell by cell: what is outside null's
// silhouette, or a balloon's or panel's borders, lets what is below show; the borders take its
// background, and the inside (the face, the interior) keeps the terminal's.

// "outside": a space joined to the block's edge by other spaces; it is not painted. "border": a
// drawn cell whose empty part faces outwards; it is painted with the background of what is
// below. "opaque": painted as always.
export type Cell = "outside" | "border" | "opaque";

type Side = "up" | "down" | "left" | "right";
const ALL: readonly Side[] = ["up", "down", "left", "right"];

// Which side the empty part of each half block or quadrant is on. A full block has none; any
// other character (the balloon's border, the tail) is treated as empty on all sides.
const EMPTY: Record<string, readonly Side[]> = {
    "█": [],
    "▀": ["down"],
    "▄": ["up"],
    "▌": ["right"],
    "▐": ["left"],
    "▖": ["up", "right"],
    "▗": ["up", "left"],
    "▘": ["down", "right"],
    "▝": ["down", "left"],
    "▛": ["down", "right"],
    "▜": ["down", "left"],
    "▙": ["up", "right"],
    "▟": ["up", "left"],
    "▚": ALL,
    "▞": ALL,
};

const STEPS: Record<Side, [number, number]> = {
    up: [-1, 0],
    down: [1, 0],
    left: [0, -1],
    right: [0, 1],
};

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

// The cells of a line without styles: one character per column; the second column of a wide one
// is left as "" (drawn).
function cells(line: string): string[] {
    const result: string[] = [];
    for (const { segment } of segmenter.segment(stripTerminalSequences(line))) {
        const width = visibleWidth(segment);
        if (width === 0) {
            continue;
        }
        result.push(segment, ...Array<string>(width - 1).fill(""));
    }
    return result;
}

// Which cells of a block of lines are painted and how.
export function mask(lines: string[]): Cell[][] {
    const grid = lines.map(cells);
    const width = Math.max(0, ...grid.map((row) => row.length));
    const height = grid.length;
    const char = (f: number, c: number) => grid[f]?.[c] ?? " ";
    const outside = grid.map(() => Array<boolean>(width).fill(false));

    // The spaces of the outline, and from them those joined by other spaces.
    const pendingOnes: [number, number][] = [];
    for (let f = 0; f < height; f++) {
        for (let c = 0; c < width; c++) {
            if ((f === 0 || c === 0 || f === height - 1 || c === width - 1) && char(f, c) === " ") {
                outside[f]![c] = true;
                pendingOnes.push([f, c]);
            }
        }
    }
    while (pendingOnes.length > 0) {
        const [f, c] = pendingOnes.pop()!;
        for (const [df, dc] of Object.values(STEPS)) {
            const [newFile, nc] = [f + df, c + dc];
            if (newFile >= 0 && newFile < height && nc >= 0 && nc < width && !outside[newFile]![nc] && char(newFile, nc) === " ") {
                outside[newFile]![nc] = true;
                pendingOnes.push([newFile, nc]);
            }
        }
    }

    const facesOut = (f: number, c: number, side: Side) => {
        const [newFile, nc] = [f + STEPS[side][0], c + STEPS[side][1]];
        return newFile < 0 || newFile >= height || nc < 0 || nc >= width || outside[newFile]![nc]!;
    };
    return grid.map((_, f) =>
        Array.from({ length: width }, (_, c): Cell => {
            if (outside[f]![c]) {
                return "outside";
            }
            const character = char(f, c);
            if (character === " " || character === "") {
                return "opaque";
            }
            const empties = EMPTY[character] ?? ALL;
            return empties.some((side) => facesOut(f, c, side)) ? "border" : "opaque";
        }),
    );
}

const SEQUENCE = /^\x1b(?:\[[0-?]*[ -/]*[@-~]|\][\s\S]*?(?:\x07|\x1b\\)|_[\s\S]*?(?:\x07|\x1b\\)|[\s\S])/;

// The background after applying an SGR's parameters.
function applySgr(background: string, params: string): string {
    const list = params === "" ? ["0"] : params.split(";");
    for (let i = 0; i < list.length; i++) {
        const p = list[i]!;
        if (p.includes(":")) {
            if (p.startsWith("48:")) {
                background = `\x1b[${p}m`;
            }
            continue;
        }
        const n = Number(p || "0");
        if (n === 0 || n === 49) {
            background = "";
        } else if ((n >= 40 && n <= 47) || (n >= 100 && n <= 107)) {
            background = `\x1b[${n}m`;
        } else if (n === 38 || n === 48 || n === 58) {
            // Extended color: 5;n or 2;r;g;b.
            const howMany = list[i + 1] === "5" ? 2 : list[i + 1] === "2" ? 4 : 0;
            if (n === 48 && howMany > 0) {
                background = `\x1b[${list.slice(i, i + 1 + howMany).join(";")}m`;
            }
            i += howMany;
        }
    }
    return background;
}

// The background active at each column of a line, up to `until` (excluded): the sequence that
// sets it, or "" if it is the terminal's.
export function backgrounds(line: string, upTo: number): string[] {
    const result: string[] = [];
    let background = "";
    let i = 0;
    while (i < line.length && result.length < upTo) {
        if (line[i] === "\x1b") {
            const sequence = SEQUENCE.exec(line.slice(i))?.[0] ?? "\x1b";
            const sgr = /^\x1b\[([0-9;:]*)m$/.exec(sequence);
            if (sgr) {
                background = applySgr(background, sgr[1]!);
            }
            i += sequence.length;
            continue;
        }
        let end = line.indexOf("\x1b", i);
        if (end === -1) {
            end = line.length;
        }
        for (const { segment } of segmenter.segment(line.slice(i, end))) {
            for (let k = 0; k < visibleWidth(segment); k++) {
                result.push(background);
            }
        }
        i = end;
    }
    return result;
}

export function backgroundAt(line: string, col: number): string {
    return backgrounds(line, col + 1)[col] ?? "";
}

// Puts `background` right before the first visible character of a chunk with styles.
function withBackground(chunk: string, background: string): string {
    if (background === "") {
        return chunk;
    }
    let i = 0;
    while (i < chunk.length && chunk[i] === "\x1b") {
        i += SEQUENCE.exec(chunk.slice(i))?.[0].length ?? 1;
    }
    return chunk.slice(0, i) + background + chunk.slice(i);
}

// Composes a null line over the one below, only on its cells that are not "outside", by
// consecutive runs of the same kind and background.
export function compose(base: string, line: string, lineCells: Cell[], col: number, total: number): string {
    const baseBackground = backgrounds(base, col + lineCells.length);
    const backgroundOf = (c: number) => (lineCells[c] === "border" ? (baseBackground[col + c] ?? "") : "");
    let result = base;
    let c = 0;
    while (c < lineCells.length) {
        if (lineCells[c] === "outside") {
            c++;
            continue;
        }
        const kind = lineCells[c];
        const background = backgroundOf(c);
        let end = c + 1;
        while (end < lineCells.length && lineCells[end] === kind && backgroundOf(end) === background) {
            end++;
        }
        const chunk = sliceByColumn(line, c, end - c, true);
        result = compositeTuiLine(result, withBackground(chunk, background), col + c, end - c, total);
        c = end;
    }
    return result;
}

type Compose = (base: string, line: string, col: number, width: number, total: number) => string;

// The lines composed with transparency, with their mask. Components that do not see the TUI
// (frame) draw them too, so the registry is shared; the oldest are forgotten so it does not
// grow without end.
const log = new Map<string, Cell[]>();
const MAX_RECORDED = 4000;
const wrappedOnes = new WeakSet<object>();

// Wraps pi's compositeLineAt (internal, like viewportTop: compare it when updating pi) so it
// composes marked lines that way. Without it, everything is composed opaque as before. Once per
// TUI is enough; repeating it does nothing.
export function makeTransparent(tui: object) {
    const withMethod = tui as { compositeLineAt?: Compose };
    const original = withMethod.compositeLineAt;
    if (wrappedOnes.has(tui) || typeof original !== "function") {
        return;
    }
    wrappedOnes.add(tui);
    withMethod.compositeLineAt = function (base, line, col, width, total) {
        const lineCells = log.get(line);
        return lineCells
            ? compose(base, line, lineCells, col, total)
            : original.call(this, base, line, col, width, total);
    };
}

// Marks an overlay's lines to be composed with transparency: with their mask, or the one that
// comes from taking them as a whole block (mask()).
export function mark(lines: readonly string[], cells: readonly Cell[][] = mask([...lines])) {
    lines.forEach((line, i) => {
        log.delete(line);
        log.set(line, [...cells[i]!]);
    });
    while (log.size > MAX_RECORDED) {
        log.delete(log.keys().next().value!);
    }
}
