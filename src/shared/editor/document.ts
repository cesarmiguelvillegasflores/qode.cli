import { columnOf, positionAt } from "./cells.ts";

const segmenter = new Intl.Segmenter();

export interface Position {
    line: number;
    // En el texto de la línea, no en la terminal.
    col: number;
}

interface Line {
    text: string;
    // Su propio final (\n, \r\n o \r): un archivo puede mezclarlos. La última no
    // tiene.
    end: string;
}

interface Change {
    from: Position;
    // Por líneas y no como texto: un \r y un \n de líneas distintas que quedaran
    // juntos se leerían como un solo salto.
    removed: Line[];
    placed: Line[];
    cursorBefore: Position;
    // Identifica el estado del documento después del cambio.
    version: number;
    // Aún puede crecer con lo que se siga escribiendo.
    open: boolean;
}

// Qué líneas cambiaron: desde cuál, cuántas había y cuántas hay.
export type OnChange = (from: number, had: number, thereIs: number) => void;

const before = (a: Position, b: Position) => a.line < b.line || (a.line === b.line && a.col < b.col);

function split(text: string): Line[] {
    const lines: Line[] = [];
    let from = 0;
    for (const { 0: end, index } of text.matchAll(/\r\n|\n|\r/g)) {
        lines.push({ text: text.slice(from, index), end });
        from = index + end.length;
    }
    return [...lines, { text: text.slice(from), end: "" }];
}

const combine = (lines: readonly Line[]) => lines.map(({ text, end }) => text + end).join("");

/**
 * El texto de un archivo mientras se edita: cursor, selección y deshacer. Lo que no
 * se toca queda igual, también los tabuladores y el final de cada línea.
 */
export class EditorDocument {
    cursor: Position = { line: 0, col: 0 };
    // El otro extremo de la selección.
    anchorId: Position | undefined;
    onChange: OnChange = () => {};
    private readonly marker: string;
    private readonly lines: Line[];
    private doneItems: Change[] = [];
    private undone: Change[] = [];
    private versionList = 0;
    private savedOne = 0;
    // La columna de la terminal que se intenta mantener al subir y bajar.
    private desired: number | undefined;

    constructor(content: string) {
        // La marca de orden de bytes no se ve, pero se conserva.
        this.marker = content.startsWith("\ufeff") ? "\ufeff" : "";
        this.lines = split(content.slice(this.marker.length));
    }

    get total() {
        return this.lines.length;
    }

    line(index: number) {
        return this.lines[index]?.text ?? "";
    }

    content() {
        return this.marker + combine(this.lines);
    }

    /** El texto de cada línea, sin sus finales. */
    texts() {
        return this.lines.map(({ text }) => text);
    }

    private get version() {
        return this.doneItems.at(-1)?.version ?? 0;
    }

    get modified() {
        return this.version !== this.savedOne;
    }

    /** Lo que se está guardando: `confirmar()` lo da por guardado si sale bien. */
    prepareSave() {
        this.closeGroup();
        const { version } = this;
        return { content: this.content(), confirm: () => (this.savedOne = version) };
    }

    selection(): [from: Position, upTo: Position] | undefined {
        const { anchorId, cursor } = this;
        if (!anchorId || (anchorId.line === cursor.line && anchorId.col === cursor.col)) {
            return undefined;
        }
        return before(anchorId, cursor) ? [anchorId, cursor] : [cursor, anchorId];
    }

    /** Lo seleccionado de esa línea, con su salto; `hasta` no entra. */
    pickedIn(index: number): { from: number; upTo: number } {
        const range = this.selection();
        if (!range || index < range[0].line || index > range[1].line) {
            return { from: 0, upTo: 0 };
        }
        return {
            from: index === range[0].line ? range[0].col : 0,
            upTo: index === range[1].line ? range[1].col : Infinity,
        };
    }

    selected() {
        const range = this.selection();
        return range ? combine(this.between(...range)) : "";
    }

    selectAll() {
        this.goTo(this.end(), false);
        this.anchorId = { line: 0, col: 0 };
    }

    goTo(position: Position, selecting: boolean) {
        this.place(position, selecting);
        this.desired = undefined;
    }

    move(a: "left" | "right" | "wordBefore" | "wordAfter" | "lineStart" | "lineEnd" | "documentStart" | "documentEnd", selecting: boolean) {
        const range = this.selection();
        if (range && !selecting && (a === "left" || a === "right")) {
            this.goTo(a === "left" ? range[0] : range[1], false);
            return;
        }
        const { cursor } = this;
        const text = this.line(cursor.line);
        const targets: Record<typeof a, () => Position> = {
            left: () => this.previous(cursor),
            right: () => this.next(cursor),
            wordBefore: () => this.wordBefore(cursor),
            wordAfter: () => this.wordAfter(cursor),
            lineStart: () => {
                // Primero, donde empieza el texto; después, el principio.
                const indentation = /^\s*/.exec(text)![0].length;
                return { line: cursor.line, col: cursor.col === indentation ? 0 : indentation };
            },
            lineEnd: () => ({ line: cursor.line, col: text.length }),
            documentStart: () => ({ line: 0, col: 0 }),
            documentEnd: () => this.end(),
        };
        this.goTo(targets[a](), selecting);
    }

    moveLines(lines: number, selecting: boolean) {
        const { cursor } = this;
        const x = this.desired ?? columnOf(this.line(cursor.line), cursor.col);
        const line = cursor.line + lines;
        if (line < 0 || line >= this.total) {
            this.goTo(line < 0 ? { line: 0, col: 0 } : this.end(), selecting);
            return;
        }
        this.place({ line, col: positionAt(this.line(line), x) }, selecting);
        this.desired = x;
    }

    /** Pone un texto en el cursor, o en lugar de lo seleccionado. */
    write(text: string) {
        const added = split(text.replace(/\r\n|\r|\n/g, this.lineEnding()));
        const isLetter = added.length === 1 && /^\S$/u.test(added[0]!.text);
        const [from, upTo] = this.selection() ?? [this.cursor, this.cursor];
        const latest = this.doneItems.at(-1);
        const continues =
            latest?.open &&
            !this.selection() &&
            isLetter &&
            this.equal(this.endOf(latest.from, latest.placed), from);
        if (continues) {
            // Una palabra se deshace entera, no letra a letra.
            this.replaceIt(from, upTo, added);
            latest.placed.at(-1)!.text += added[0]!.text;
            latest.version = ++this.versionList;
            this.undone = [];
            this.goTo(this.endOf(from, added), false);
            return;
        }
        this.change(from, upTo, added, isLetter);
    }

    /** Una línea nueva con la sangría de la actual. */
    skip() {
        const [from] = this.selection() ?? [this.cursor];
        const indentation = /^[ \t]*/.exec(this.line(from.line).slice(0, from.col))![0];
        this.write(`\n${indentation}`);
    }

    erase(what: "before" | "after" | "wordBefore" | "wordAfter") {
        const range = this.selection();
        const { cursor } = this;
        const [from, upTo] =
            range ??
            (what === "before"
                ? [this.previous(cursor), cursor]
                : what === "after"
                  ? [cursor, this.next(cursor)]
                  : what === "wordBefore"
                    ? [this.wordBefore(cursor), cursor]
                    : [cursor, this.wordAfter(cursor)]);
        if (!this.equal(from, upTo)) {
            this.change(from, upTo, split(""), false);
        }
    }

    /** Tab: con varias líneas seleccionadas las mete hacia dentro. */
    indent() {
        const range = this.selection();
        if (range && range[0].line !== range[1].line) {
            const unit = this.indentUnit();
            this.changeLines((text) => (text === "" ? text : unit + text));
        } else {
            const unit = this.indentUnit();
            const [from] = range ?? [this.cursor];
            const x = columnOf(this.line(from.line), from.col);
            this.write(unit === "\t" ? unit : " ".repeat(unit.length - (x % unit.length)));
        }
    }

    unindent() {
        const unit = this.indentUnit();
        const spaces = unit === "\t" ? 4 : unit.length;
        this.changeLines((text) => text.replace(new RegExp(`^(\\t| {1,${spaces}})`), ""));
    }

    undo() {
        const change = this.doneItems.pop();
        if (change) {
            this.replaceIt(change.from, this.endOf(change.from, change.placed), change.removed);
            this.undone.push({ ...change, open: false });
            this.goTo(change.cursorBefore, false);
        }
        return change !== undefined;
    }

    redo() {
        const change = this.undone.pop();
        if (change) {
            this.replaceIt(change.from, this.endOf(change.from, change.removed), change.placed);
            this.doneItems.push(change);
            this.goTo(this.endOf(change.from, change.placed), false);
        }
        return change !== undefined;
    }

    private change(from: Position, upTo: Position, placed: Line[], isOpen: boolean) {
        const removed = this.between(from, upTo);
        this.closeGroup();
        this.doneItems.push({ from, removed, placed, cursorBefore: this.cursor, version: ++this.versionList, open: isOpen });
        this.undone = [];
        this.replaceIt(from, upTo, placed);
        this.goTo(this.endOf(from, placed), false);
    }

    // Cambia el principio de las líneas seleccionadas en un solo paso, sin perder
    // la selección.
    private changeLines(change: (text: string) => string) {
        const [from, upTo] = this.selection() ?? [this.cursor, this.cursor];
        // Una línea de la que solo está seleccionado el salto anterior no cuenta.
        const lastOne = upTo.line > from.line && upTo.col === 0 ? upTo.line - 1 : upTo.line;
        const start = { line: from.line, col: 0 };
        const end = { line: lastOne, col: this.line(lastOne).length };
        const lines = this.between(start, end);
        const added = lines.map(({ text, end }) => ({ text: change(text), end }));
        if (added.every(({ text }, i) => text === lines[i]!.text)) {
            return;
        }
        const { cursor, anchorId } = this;
        const runs = new Map(lines.map(({ text }, i) => [from.line + i, change(text).length - text.length]));
        const runIt = ({ line, col }: Position) => ({
            line,
            col: Math.max(0, col + (col === 0 && this.selection() ? 0 : (runs.get(line) ?? 0))),
        });
        const targets = [runIt(cursor), anchorId && runIt(anchorId)] as const;
        this.change(start, end, added, false);
        this.goTo(targets[0], false);
        this.anchorId = targets[1];
    }

    private closeGroup() {
        const latest = this.doneItems.at(-1);
        if (latest) {
            latest.open = false;
        }
    }

    private place(position: Position, selecting: boolean) {
        this.anchorId = selecting ? (this.anchorId ?? this.cursor) : undefined;
        const line = Math.max(0, Math.min(position.line, this.total - 1));
        const text = this.line(line);
        const col = Math.max(0, Math.min(position.col, text.length));
        // Nunca en medio de un carácter de varias unidades, como un emoji.
        this.cursor = { line, col: segmenter.segment(text).containing(col)?.index ?? col };
    }

    private replaceIt(from: Position, upTo: Position, added: readonly Line[]) {
        const newOnes = added.map((line) => ({ ...line }));
        const lastOne = this.lines[upTo.line]!;
        newOnes[0]!.text = this.line(from.line).slice(0, from.col) + newOnes[0]!.text;
        const end = newOnes.at(-1)!;
        end.text += lastOne.text.slice(upTo.col);
        end.end = lastOne.end;
        const had = upTo.line - from.line + 1;
        this.lines.splice(from.line, had, ...newOnes);
        this.onChange(from.line, had, newOnes.length);
    }

    // Un trozo del documento: su última línea no lleva final, como al partir un texto.
    private between(from: Position, upTo: Position): Line[] {
        return this.lines.slice(from.line, upTo.line + 1).map(({ text, end }, i) => {
            const isLast = from.line + i === upTo.line;
            return {
                text: text.slice(i === 0 ? from.col : 0, isLast ? upTo.col : undefined),
                end: isLast ? "" : end,
            };
        });
    }

    // Dónde acaba un trozo que empieza en esa posición.
    private endOf(from: Position, lines: readonly Line[]): Position {
        const { length } = lines.at(-1)!.text;
        return lines.length === 1
            ? { line: from.line, col: from.col + length }
            : { line: from.line + lines.length - 1, col: length };
    }

    private end(): Position {
        const line = this.total - 1;
        return { line, col: this.line(line).length };
    }

    private equal(a: Position, b: Position) {
        return a.line === b.line && a.col === b.col;
    }

    private previous({ line, col }: Position): Position {
        if (col > 0) {
            return { line, col: segmenter.segment(this.line(line)).containing(col - 1)!.index };
        }
        return line > 0 ? { line: line - 1, col: this.line(line - 1).length } : { line, col };
    }

    private next({ line, col }: Position): Position {
        const letter = segmenter.segment(this.line(line)).containing(col);
        if (letter) {
            return { line, col: letter.index + letter.segment.length };
        }
        return line < this.total - 1 ? { line: line + 1, col: 0 } : { line, col };
    }

    private wordBefore(position: Position): Position {
        const { line, col } = position;
        if (col === 0) {
            return this.previous(position);
        }
        const rest = this.line(line).slice(0, col).replace(/([\p{L}\p{M}\p{N}_]+|[^\p{L}\p{M}\p{N}_\s]+|^)\s*$/u, "");
        return { line, col: rest.length };
    }

    private wordAfter(position: Position): Position {
        const { line, col } = position;
        const rest = this.line(line).slice(col);
        if (rest === "") {
            return this.next(position);
        }
        return { line, col: col + /^\s*([\p{L}\p{M}\p{N}_]+|[^\p{L}\p{M}\p{N}_\s]+|$)/u.exec(rest)![0].length };
    }

    // Los que ya usa el archivo.
    private lineEnding() {
        return this.lines[0]!.end || "\n";
    }

    private indentUnit() {
        for (const { text } of this.lines) {
            const indentation = /^(\t| {2,8}(?=\S))/.exec(text)?.[0];
            if (indentation) {
                return indentation;
            }
        }
        return "    ";
    }
}
