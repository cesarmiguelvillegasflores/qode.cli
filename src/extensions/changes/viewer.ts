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

// Las que se preparan de un archivo: nadie repasa más aquí.
const MAX_LINES = 20_000;
// La ruta y una separación.
const ROWS_ABOVE = 2;
// Las que se ven por encima del primer cambio al abrirlo.
const CONTEXT = 3;
const WHEEL = 3;
// Más texto tardaría en colorearse.
const COLORABLE = 200_000;

export interface Options {
    // El archivo entero con sus cambios; undefined si su contenido no se puede mostrar.
    readDiff: (picked: Selectable) => Promise<string[] | undefined>;
    colorize: (path: string, text: string) => string[];
    copy: (text: string) => void;
    theme: Theme;
    redraw: () => void;
}

interface ReadResult {
    // Una por fila, también las borradas.
    lines: DiffLine[];
    // El texto de esas filas, solo para leer: lleva el cursor y la selección.
    document: EditorDocument;
    colors: (string | undefined)[] | undefined;
    // Por qué no hay ninguna.
    message: string;
}

// Un tramo de filas; las dos entran.
export interface Span {
    from: number;
    upTo: number;
}

// Un archivo entero con lo agregado y lo eliminado, por el que moverse y donde señalar:
// la columna derecha.
export class Viewer {
    private readonly options: Options;
    private picked: Selectable | undefined;
    // Al volver a leer los cambios, los archivos son otros y su contenido también.
    private readonly readItems = new WeakMap<File, ReadResult>();
    private isReading = false;
    // Dónde estaba el cursor, si se vuelve a leer el mismo archivo.
    private previous: Position | undefined;
    // La primera fila y columna que se ven. Sin fila, la del cursor con contexto.
    private up: number | undefined;
    private left = 0;
    // El cursor manda sobre el desplazamiento, salvo tras la rueda.
    private followCursor = true;
    private highlightedOne: Span | undefined;
    // Del último dibujo.
    private height = 1;
    private width = 1;
    private textCol = 0;

    constructor(options: Options) {
        this.options = options;
    }

    private get wasRead() {
        return this.picked && this.readItems.get(this.picked.file);
    }

    /** Las filas de una página, con una de la anterior. */
    get page() {
        return Math.max(1, this.height - 1);
    }

    get readingChosen() {
        return this.picked !== undefined && !this.wasRead;
    }

    /** Sus filas, si ya se leyó y se puede ver. */
    get lines(): readonly DiffLine[] | undefined {
        const lines = this.wasRead?.lines;
        return lines && lines.length > 0 ? lines : undefined;
    }

    /** La línea del archivo de ahora que hay en el cursor, o la siguiente si se borró. */
    get currentLine() {
        const { wasRead } = this;
        if (!wasRead) {
            return undefined;
        }
        const { line } = wasRead.document.cursor;
        const stillLeft = ({ kind }: DiffLine) => kind === "more" || kind === "equal";
        return (wasRead.lines.slice(line).find(stillLeft) ?? wasRead.lines.findLast(stillLeft))?.num;
    }

    /** Hay algo señalado, pero solo espacios o líneas vacías. */
    get pointedEmpty() {
        const document = this.wasRead?.document;
        return document?.selection() !== undefined && document.selected().trim() === "";
    }

    /** Las filas señaladas. */
    get pointed(): Span | undefined {
        const range = this.wasRead?.document.selection();
        if (!range) {
            return undefined;
        }
        const [{ line: from }, end] = range;
        // Bajar con shift deja el cursor al principio de la siguiente.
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

    // De uno en uno: al recorrer la lista deprisa se saltan los de en medio, en vez
    // de abrir un git por cada uno.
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

    /** Trae esas filas a la vista y atenúa las demás; sin ninguna, deja de hacerlo. */
    highlight(span: Span | undefined) {
        this.highlightedOne = span;
        const total = this.lines?.length ?? 0;
        if (span) {
            this.up = Math.max(0, Math.min(span.from - 1, total - this.height));
            this.left = 0;
            this.followCursor = false;
        }
    }

    /** Dónde se ven esas filas, contando desde la primera que dibuja `dibujar()`. */
    spotOf({ from, upTo }: Span) {
        const up = this.up ?? 0;
        const row = Math.max(0, Math.min(from - up, this.height - 1));
        const end = Math.max(row, Math.min(upTo - up, this.height - 1));
        return { row: ROWS_ABOVE + row, height: end - row + 1 };
    }

    /** El primer grupo de líneas que cambiaron. */
    get firstChange(): Span | undefined {
        const lines = this.lines ?? [];
        const doesChange = ({ kind }: DiffLine) => kind === "more" || kind === "less";
        const from = lines.findIndex(doesChange);
        const continues = lines.findIndex((line, i) => i > from && !doesChange(line));
        return from < 0 ? undefined : { from, upTo: (continues < 0 ? lines.length : continues) - 1 };
    }

    /** Mueve lo que se ve, sin el cursor. */
    scroll(rows: number) {
        this.up = Math.max(0, (this.up ?? 0) + rows);
        this.followCursor = false;
    }

    /** Quita lo señalado; false si no había nada. */
    release() {
        const document = this.wasRead?.document;
        if (!document?.selection()) {
            return false;
        }
        document.goTo(document.cursor, false);
        return true;
    }

    /** Una tecla para moverse, señalar o copiar; false si no es ninguna. */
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

    // Al principio del cambio siguiente o del anterior: un grupo de líneas seguidas.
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

    /** Con la posición contada desde la esquina de lo que dibuja `dibujar()`. */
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

    /** `alto` filas de `ancho` columnas. `activo` si tiene el teclado. */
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
        // El número, y el signo entre dos espacios.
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
            // En un sitio mínimo no cabe ni el número.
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

    // Cada lado aparte: juntas, las líneas de antes y las de ahora no son un programa.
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
        // Entre trozos, unos puntos; el primero no los necesita.
        .filter(({ kind, text }, i) => i > 0 || kind !== "chunk" || text !== "")
        .map((line) => (line.kind === "chunk" ? { ...line, text: `⋯ ${line.text}`.trimEnd() } : line));
    const areLeftOver = diff.length - MAX_LINES;
    return areLeftOver > 0 ? [...lines, { kind: "notice", text: texts().trimmed(areLeftOver) }] : lines;
}
