import type { Theme } from "@earendil-works/pi-coding-agent";
import { decodePrintableKey, parseKey, visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import type { File } from "../../shared/changes.ts";
import { columnOf, showable, positionAt } from "../../shared/editor/cells.ts";
import { EditorDocument } from "../../shared/editor/document.ts";
import type { Position } from "../../shared/editor/document.ts";
import { paintLine } from "../../shared/editor/paint.ts";
import { escapeLine, trim } from "../../shared/text.ts";
import { COLORS, BACKGROUNDS, readLines, split } from "./diff.ts";
import type { DiffLine } from "./diff.ts";
import { adjust, onBothSides, paintCounter, paintType } from "./line.ts";
import type { Selectable } from "./list.ts";
import { texts } from "./texts.ts";

// How many of a file are prepared: nobody reviews more here.
const MAX_LINES = 20_000;
// The path and a gap.
const ROWS_ABOVE = 2;
// How many are seen above the first change when opening it.
const CONTEXT = 3;
const WHEEL = 3;
// More text would take too long to color.
const COLORABLE = 200_000;

export interface Options {
    // The whole file with its changes; undefined if its content cannot be shown.
    readDiff: (picked: Selectable) => Promise<string[] | undefined>;
    colorize: (path: string, text: string) => string[];
    copy: (text: string) => void;
    theme: Theme;
    redraw: () => void;
}

interface ReadResult {
    // One per row, deleted ones too.
    lines: DiffLine[];
    // The text of those rows, read only: it holds the cursor and the selection.
    document: EditorDocument;
    colors: (string | undefined)[] | undefined;
    // Why there are none.
    message: string;
}

// A span of rows; both ends included.
export interface Span {
    from: number;
    upTo: number;
}

// A whole file with what was added and removed, to move through and point at: the right column.
export class Viewer {
    private readonly options: Options;
    private picked: Selectable | undefined;
    // On reading the changes again, the files are others and so is their content.
    private readonly readItems = new WeakMap<File, ReadResult>();
    private isReading = false;
    // Where the cursor was, if the same file is read again.
    private previous: Position | undefined;
    // The first row and column in view. Without a row, the cursor's with context.
    private up: number | undefined;
    private left = 0;
    // The cursor rules over scrolling, except after the wheel.
    private followCursor = true;
    private highlightedOne: Span | undefined;
    // From the last drawing.
    private height = 1;
    private width = 1;
    private textCol = 0;

    constructor(options: Options) {
        this.options = options;
    }

    private get wasRead() {
        return this.picked && this.readItems.get(this.picked.file);
    }

    /** The rows of a page, with one from the previous one. */
    get page() {
        return Math.max(1, this.height - 1);
    }

    get readingChosen() {
        return this.picked !== undefined && !this.wasRead;
    }

    /** Its rows, if it has been read and can be shown. */
    get lines(): readonly DiffLine[] | undefined {
        const lines = this.wasRead?.lines;
        return lines && lines.length > 0 ? lines : undefined;
    }

    /** The line of the current file under the cursor, or the next one if it was deleted. */
    get currentLine() {
        const { wasRead } = this;
        if (!wasRead) {
            return undefined;
        }
        const { line } = wasRead.document.cursor;
        const stillLeft = ({ kind }: DiffLine) => kind === "more" || kind === "equal";
        return (wasRead.lines.slice(line).find(stillLeft) ?? wasRead.lines.findLast(stillLeft))?.num;
    }

    /** Something is selected, but only spaces or empty lines. */
    get pointedEmpty() {
        const document = this.wasRead?.document;
        return document?.selection() !== undefined && document.selected().trim() === "";
    }

    /** The selected rows. */
    get pointed(): Span | undefined {
        const range = this.wasRead?.document.selection();
        if (!range) {
            return undefined;
        }
        const [{ line: from }, end] = range;
        // Moving down with shift leaves the cursor at the start of the next one.
        return { from, upTo: end.col === 0 && end.line > from ? end.line - 1 : end.line };
    }

    show(picked: Selectable | undefined) {
        if (picked?.file === this.picked?.file) {
            return;
        }
        const same = picked?.path === this.picked?.path;
        this.previous = same ? (this.wasRead?.document.cursor ?? this.previous) : undefined;
        if (!same) {
            this.up = undefined;
            this.left = 0;
        }
        this.followCursor = true;
        this.highlightedOne = undefined;
        this.picked = picked;
        this.read();
    }

    forgetColors() {
        if (this.wasRead) {
            this.wasRead.colors = undefined;
        }
    }

    // One at a time: going through the list quickly skips the ones in between, instead of
    // running a git for each.
    private read() {
        const { picked } = this;
        if (this.isReading || !picked || this.readItems.has(picked.file)) {
            return;
        }
        this.isReading = true;
        this.options
            .readDiff(picked)
            .catch(() => undefined)
            .then((diff) => {
                const t = texts();
                const lines = diff ? prepareLines(diff) : [];
                const document = new EditorDocument(lines.map(({ text }) => text).join("\n"));
                const first = Math.max(0, lines.findIndex(({ kind }) => kind === "more" || kind === "less"));
                const previous = this.picked === picked ? this.previous : undefined;
                document.goTo(previous ?? { line: first, col: 0 }, false);
                this.readItems.set(picked.file, {
                    lines,
                    document,
                    colors: undefined,
                    message: diff ? t.noLines : t.opaque,
                });
                this.isReading = false;
                this.read();
                this.options.redraw();
            });
    }

    /** Brings those rows into view and dims the rest; with none, stops doing it. */
    highlight(span: Span | undefined) {
        this.highlightedOne = span;
        const total = this.lines?.length ?? 0;
        if (span) {
            this.up = Math.max(0, Math.min(span.from - 1, total - this.height));
            this.left = 0;
            this.followCursor = false;
        }
    }

    /** Where those rows are seen, counting from the first one `draw()` draws. */
    spotOf({ from, upTo }: Span) {
        const up = this.up ?? 0;
        const row = Math.max(0, Math.min(from - up, this.height - 1));
        const end = Math.max(row, Math.min(upTo - up, this.height - 1));
        return { row: ROWS_ABOVE + row, height: end - row + 1 };
    }

    /** The first group of lines that changed. */
    get firstChange(): Span | undefined {
        const lines = this.lines ?? [];
        const doesChange = ({ kind }: DiffLine) => kind === "more" || kind === "less";
        const from = lines.findIndex(doesChange);
        const continues = lines.findIndex((line, i) => i > from && !doesChange(line));
        return from < 0 ? undefined : { from, upTo: (continues < 0 ? lines.length : continues) - 1 };
    }

    /** Moves what is in view, without the cursor. */
    scroll(rows: number) {
        this.up = Math.max(0, (this.up ?? 0) + rows);
        this.followCursor = false;
    }

    /** Removes the selection; false if there was none. */
    release() {
        const document = this.wasRead?.document;
        if (!document?.selection()) {
            return false;
        }
        document.goTo(document.cursor, false);
        return true;
    }

    /** A key to move, select or copy; false if it is none of them. */
    key(data: string) {
        const document = this.wasRead?.document;
        const key = parseKey(data)?.toLowerCase();
        if (!document) {
            return false;
        }
        const withShift = key?.includes("shift+") ?? false;
        const move = (a: Parameters<EditorDocument["move"]>[0]) => () => document.move(a, withShift);
        const lines = (n: number) => () => document.moveLines(n, withShift);
        const actions: Record<string, () => void> = {
            left: move("left"),
            right: move("right"),
            "ctrl+left": move("wordBefore"),
            "alt+left": move("wordBefore"),
            "ctrl+right": move("wordAfter"),
            "alt+right": move("wordAfter"),
            home: move("lineStart"),
            end: move("lineEnd"),
            "ctrl+home": move("documentStart"),
            "ctrl+end": move("documentEnd"),
            up: lines(-1),
            down: lines(1),
            pageup: lines(-this.page),
            pagedown: lines(this.page),
            space: lines(this.page),
            "ctrl+a": () => document.selectAll(),
        };
        const letter = decodePrintableKey(data) ?? data;
        const action =
            letter === "]"
                ? () => this.skip(1)
                : letter === "["
                  ? () => this.skip(-1)
                  : key && actions[key.replace("shift+", "")];
        if (action) {
            action();
            this.followCursor = true;
            return true;
        }
        if (key === "ctrl+c" && document.selection()) {
            this.options.copy(document.selected());
            return true;
        }
        return false;
    }

    // To the start of the next or previous change: a group of consecutive lines.
    private skip(step: 1 | -1) {
        const { lines, document } = this.wasRead!;
        const doesChange = (i: number) => lines[i]?.kind === "more" || lines[i]?.kind === "less";
        for (let i = document.cursor.line + step; i >= 0 && i < lines.length; i += step) {
            if (doesChange(i) && !doesChange(i - 1)) {
                document.goTo({ line: i, col: 0 }, false);
                return;
            }
        }
    }

    /** With the position counted from the corner of what `draw()` draws. */
    handleMouse(event: TuiMouseEvent): TuiMouseEventResult {
        if (event.type === "wheel" && event.wheelDelta) {
            this.scroll(Math.sign(event.wheelDelta) * WHEEL);
            return { handled: true };
        }
        const { wasRead } = this;
        if (event.button !== "left" || !wasRead) {
            return { handled: true };
        }
        const { document } = wasRead;
        const position = (): Position => {
            const line = Math.max(0, Math.min((this.up ?? 0) + event.y - ROWS_ABOVE, document.total - 1));
            const x = Math.max(0, event.x - this.textCol) + this.left;
            return { line, col: positionAt(document.line(line), x) };
        };
        if (event.type === "press" && event.y >= ROWS_ABOVE && event.y < ROWS_ABOVE + this.height) {
            document.goTo(position(), event.shift);
            this.followCursor = true;
            return { handled: true, capture: true };
        }
        if (event.type === "drag") {
            document.goTo(position(), true);
            this.followCursor = true;
        }
        return { handled: true };
    }

    /** `height` rows of `width` columns. `isActive` if it has the keyboard. */
    draw(width: number, height: number, isActive: boolean): string[] {
        const file = this.picked?.file;
        this.height = Math.max(1, height - ROWS_ABOVE);
        const lines = [
            file ? this.drawHeader(file, width, isActive) : "",
            "",
            ...(file ? this.drawBody(width, isActive) : []),
        ];
        return Array.from({ length: height }, (_, i) => adjust(lines[i] ?? "", width));
    }

    private drawHeader(file: File, width: number, isActive: boolean) {
        const { theme } = this.options;
        const counter = paintCounter(theme, file);
        const isFree = Math.max(1, width - 2 - visibleWidth(counter) - 2);
        const path = trim(escapeLine(file.path), isFree, "start");
        const before =
            file.before === undefined
                ? ""
                : trim(`  ← ${escapeLine(file.before)}`, isFree - visibleWidth(path), "end");
        return onBothSides(
            `${paintType(theme, file)} ` +
                theme.fg(isActive ? "accent" : "text", theme.bold(path)) +
                theme.fg("dim", before),
            counter,
            width,
        );
    }

    private drawBody(width: number, isActive: boolean): string[] {
        const { theme } = this.options;
        const { wasRead } = this;
        if (!wasRead) {
            return [theme.fg("muted", trim(texts().isReading, width, "end"))];
        }
        const { lines, document } = wasRead;
        if (lines.length === 0) {
            return split(wasRead.message, width).map((row) => theme.fg("muted", row));
        }
        wasRead.colors ??= this.colorize(wasRead);
        const { colors } = wasRead;
        const figures = String(lines.reduce((larger, { num = 0 }) => Math.max(larger, num), 0)).length;
        // The number, and the sign between two spaces.
        this.textCol = figures + 3;
        this.width = Math.max(1, width - this.textCol);
        this.place(document);
        const up = this.up ?? 0;
        return lines.slice(up, up + this.height).map(({ kind, num, text }, i) => {
            const index = up + i;
            const atCursor = isActive && index === document.cursor.line;
            const sign = kind === "more" ? "+" : kind === "less" ? "-" : " ";
            const { highlightedOne } = this;
            const explainedOne = highlightedOne && index >= highlightedOne.from && index <= highlightedOne.upTo;
            const isOff = highlightedOne && !explainedOne;
            const background = isOff ? undefined : BACKGROUNDS[kind];
            const content = paintLine({
                theme,
                text,
                colored: isOff ? undefined : colors[index],
                color: isOff ? "dim" : kind === "equal" ? "text" : COLORS[kind],
                background,
                picked: document.pickedIn(index),
                cursor: atCursor ? document.cursor.col : undefined,
                left: this.left,
                width: this.width,
            });
            const filler = " ".repeat(Math.max(0, this.width - visibleWidth(content)));
            const numbered =
                theme.fg(atCursor ? "accent" : "dim", String(num ?? "").padStart(figures)) +
                (explainedOne ? theme.fg("accent", "▌") : " ") +
                theme.fg(COLORS[kind], `${sign} `);
            // In a tiny space not even the number fits.
            return width > this.textCol
                ? (background ? theme.bg(background, numbered) : numbered) + content + (background ? theme.bg(background, filler) : filler)
                : trim(sign + showable(text).replace(/\t/g, " "), width, "end");
        });
    }

    private place(document: EditorDocument) {
        const { cursor } = document;
        this.up ??= cursor.line - CONTEXT;
        if (this.followCursor) {
            const x = columnOf(document.line(cursor.line), cursor.col);
            this.up = Math.max(Math.min(this.up, cursor.line), cursor.line - this.height + 1);
            this.left = Math.max(Math.min(this.left, x), x - this.width + 1);
        }
        this.up = Math.max(0, Math.min(this.up, document.total - this.height));
    }

    // Each side apart: together, the old lines and the new ones are not a program.
    private colorize({ lines }: ReadResult): (string | undefined)[] {
        const path = this.picked!.file.path;
        const colors = Array<string | undefined>(lines.length).fill(undefined);
        for (const side of ["less", "more"] as const) {
            const theirMany = lines.flatMap(({ kind }, i) => (kind === side || kind === "equal" ? [i] : []));
            const text = theirMany.map((i) => showable(lines[i]!.text)).join("\n");
            if (text.length <= COLORABLE && lines.some(({ kind }) => kind === side)) {
                this.options.colorize(path, text).forEach((line, i) => {
                    if (theirMany[i] !== undefined) {
                        colors[theirMany[i]] = line;
                    }
                });
            }
        }
        return colors;
    }
}

function prepareLines(diff: string[]): DiffLine[] {
    const lines = readLines(diff.slice(0, MAX_LINES))
        // Dots between chunks; the first one does not need them.
        .filter(({ kind, text }, i) => i > 0 || kind !== "chunk" || text !== "")
        .map((line) => (line.kind === "chunk" ? { ...line, text: `⋯ ${line.text}`.trimEnd() } : line));
    const areLeftOver = diff.length - MAX_LINES;
    return areLeftOver > 0 ? [...lines, { kind: "notice", text: texts().trimmed(areLeftOver) }] : lines;
}
