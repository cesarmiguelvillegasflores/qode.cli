import type { Theme } from "@earendil-works/pi-coding-agent";
import { decodePrintableKey, parseKey, visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { escapeLine, trim } from "../text.ts";
import { columnOf, showable, positionAt } from "./cells.ts";
import type { Result } from "./disk.ts";
import { EditorDocument } from "./document.ts";
import type { Position } from "./document.ts";
import { paintLine } from "./paint.ts";
import { texts } from "./texts.ts";

// El título y una separación.
const TEXT_ROW = 2;
// Se colorea cuando el usuario deja de escribir: el archivo entero cada vez.
const COLOR_WAIT = 150;
const COLORABLE = 300_000;
const WHEEL = 3;

const PASTE = /^\x1b\[200~([^]*)\x1b\[201~$/;

type Option = keyof ReturnType<typeof texts>["options"];

interface Question {
    text: string;
    options: readonly Option[];
    chosen: number;
    // Cerrar el editor cuando se guarde.
    onClose: boolean;
}

export interface Options {
    // Como se enseña, sin escapar.
    path: string;
    content: string;
    line?: number | undefined;
    // Con `forzar`, aunque el archivo haya cambiado por fuera.
    save: (content: string, force: boolean) => Promise<Result>;
    // Lo que hay ahora en el disco, si se puede abrir.
    reload: () => Promise<string | undefined>;
    colorize: (text: string) => string[];
    copy: (text: string) => void;
    theme: Theme;
    redraw: () => void;
    close: () => void;
}

// Lo último que se copió, para pegarlo también en otro archivo.
let clipboard = "";

// Edita un archivo en el sitio que le den: un panel propio (extensión `editor`) o una
// columna de otra vista (`cambios`), que ponen el marco y dicen dónde va el pie.
export class Editor {
    focused = false;
    private readonly options: Options;
    private document: EditorDocument;
    // Las líneas ya coloreadas; la que cambió espera sin color.
    private colors: (string | undefined)[] = [];
    private clock: NodeJS.Timeout | undefined;
    private question: Question | undefined;
    private notice: { text: string; color: "success" | "warning" | "error" } | undefined;
    private saving = false;
    private up = 0;
    private left = 0;
    // Del último dibujo.
    private height = 1;
    private width = 1;
    private textCol = 0;
    private buttons: { from: number; upTo: number; index: number }[] = [];
    // El cursor manda sobre el desplazamiento, salvo tras la rueda.
    private followCursor = true;

    constructor(options: Options) {
        this.options = options;
        this.document = this.open(options.content);
        if (options.line !== undefined) {
            this.document.goTo({ line: options.line - 1, col: 0 }, false);
            // Con contexto por encima.
            this.up = Math.max(0, options.line - 6);
        }
    }

    get modified() {
        return this.document.modified;
    }

    private open(content: string) {
        const document = new EditorDocument(content);
        document.onChange = (from, had, thereIs) => {
            this.colors.splice(from, had, ...Array<undefined>(thereIs).fill(undefined));
            this.scheduleColor();
        };
        this.document = document;
        this.colorize();
        return document;
    }

    /** El archivo cambió por fuera. Sin cambios propios, se enseña lo nuevo. */
    externalChange(content: string | undefined) {
        const t = texts();
        if (content === undefined || this.modified) {
            this.notice = { text: t.externalChange, color: "warning" };
        } else {
            this.put(content);
            this.notice = { text: t.reloaded, color: "success" };
        }
        this.options.redraw();
    }

    dispose() {
        clearTimeout(this.clock);
    }

    invalidate() {
        this.colorize();
    }

    private put(content: string) {
        const { cursor } = this.document;
        this.open(content).goTo(cursor, false);
    }

    private scheduleColor() {
        clearTimeout(this.clock);
        this.clock = setTimeout(() => {
            this.colorize();
            this.options.redraw();
        }, COLOR_WAIT);
    }

    private colorize() {
        const text = this.document.texts().map(showable).join("\n");
        const lines = text.length > COLORABLE ? [] : this.options.colorize(text);
        this.colors = Array.from({ length: this.document.total }, (_, i) => lines[i]);
    }

    handleInput(data: string) {
        if (this.saving) {
            return;
        }
        this.notice = undefined;
        if (this.question) {
            this.answer(this.question, data);
            return;
        }
        this.followCursor = true;
        const { document } = this;
        const pastedIn = PASTE.exec(data);
        if (pastedIn) {
            document.write(pastedIn[1]!);
            return;
        }
        const key = parseKey(data)?.toLowerCase();
        const withShift = key?.includes("shift+") ?? false;
        const action = key && this.actionOf(key.replace("shift+", ""), withShift);
        if (action) {
            action();
            return;
        }
        const letter = decodePrintableKey(data) ?? data;
        if (!/\p{Cc}/u.test(letter)) {
            document.write(letter);
        }
    }

    private actionOf(key: string, withShift: boolean): (() => void) | undefined {
        const { document } = this;
        const move = (a: Parameters<EditorDocument["move"]>[0]) => () => document.move(a, withShift);
        const lines = (n: number) => () => document.moveLines(n, withShift);
        const page = Math.max(1, this.height - 1);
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
            pageup: lines(-page),
            pagedown: lines(page),
            enter: () => document.skip(),
            tab: () => (withShift ? document.unindent() : document.indent()),
            backspace: () => document.erase("before"),
            delete: () => document.erase("after"),
            "ctrl+backspace": () => document.erase("wordBefore"),
            "alt+backspace": () => document.erase("wordBefore"),
            "ctrl+w": () => document.erase("wordBefore"),
            "ctrl+delete": () => document.erase("wordAfter"),
            "alt+delete": () => document.erase("wordAfter"),
            "ctrl+a": () => document.selectAll(),
            "ctrl+c": () => this.copy(),
            "ctrl+x": () => {
                if (this.copy()) {
                    document.erase("before");
                }
            },
            "ctrl+v": () => {
                if (clipboard !== "") {
                    document.write(clipboard);
                }
            },
            "ctrl+z": () => (withShift ? document.redo() : document.undo()),
            "ctrl+y": () => document.redo(),
            "ctrl+s": () => void this.save(false, false),
            escape: () => this.exit(),
        };
        return actions[key];
    }

    private copy() {
        const text = this.document.selected();
        if (text === "") {
            return false;
        }
        clipboard = text;
        this.options.copy(text);
        this.notice = { text: texts().copied, color: "success" };
        return true;
    }

    /** Cierra, o antes pregunta si hay cambios sin guardar. */
    exit() {
        if (!this.modified) {
            this.options.close();
            return;
        }
        this.ask(texts().unsaved, ["save", "discard", "follow"], true);
    }

    private ask(text: string, options: readonly Option[], onClose: boolean) {
        this.question = { text, options, chosen: 0, onClose };
    }

    private answer(question: Question, data: string) {
        const { options } = question;
        const key = parseKey(data);
        if (key === "escape") {
            this.question = undefined;
        } else if (key === "left" || key === "right" || key === "tab") {
            const step = key === "left" ? -1 : 1;
            question.chosen = (question.chosen + step + options.length) % options.length;
        } else if (key === "enter") {
            this.decide(question, options[question.chosen]!);
        }
    }

    private decide({ onClose }: Question, option: Option) {
        this.question = undefined;
        switch (option) {
            case "save":
            case "overwrite":
                void this.save(option === "overwrite", onClose);
                break;
            case "discard":
                this.options.close();
                break;
            case "reload":
                void this.reload();
                break;
            case "follow":
                break;
        }
    }

    private async reload() {
        const content = await this.options.reload();
        if (content === undefined) {
            this.notice = { text: texts().reasons.doesNotExist, color: "error" };
        } else {
            this.put(content);
        }
        this.options.redraw();
    }

    private async save(force: boolean, onClose: boolean) {
        const t = texts();
        const { content, confirm } = this.document.prepareSave();
        this.saving = true;
        const result = await this.options.save(content, force);
        this.saving = false;
        if (result.kind === "saved") {
            confirm();
            this.notice = { text: t.saved, color: "success" };
            if (onClose) {
                this.options.close();
                return;
            }
        } else if (result.kind === "changed") {
            this.ask(t.externalChange, ["follow", "overwrite", "reload"], onClose);
        } else {
            this.notice = { text: t.notSaved(result.message), color: "error" };
        }
        this.options.redraw();
    }

    /** Con la posición contada desde la esquina de lo que dibuja `dibujar()`. */
    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (event.type === "wheel" && event.wheelDelta) {
            this.up += Math.sign(event.wheelDelta) * WHEEL;
            this.followCursor = false;
            return { handled: true };
        }
        if (event.button !== "left" || this.saving || this.question) {
            return { handled: true };
        }
        const inText = event.y >= TEXT_ROW && event.y < TEXT_ROW + this.height;
        if (event.type === "press" && inText) {
            this.document.goTo(this.positionOf(event), event.shift);
            this.followCursor = true;
            return { handled: true, capture: true };
        }
        if (event.type === "drag") {
            this.document.goTo(this.positionOf(event), true);
            this.followCursor = true;
        }
        return { handled: true };
    }

    /** Un clic en esa columna del pie. */
    pressFooter(x: number) {
        const button = this.buttons.find(({ from, upTo }) => x >= from && x < upTo);
        if (this.question && button && !this.saving) {
            this.decide(this.question, this.question.options[button.index]!);
        }
    }

    private positionOf({ x, y }: TuiMouseEvent): Position {
        const { document } = this;
        const line = Math.max(0, Math.min(this.up + y - TEXT_ROW, document.total - 1));
        return { line, col: positionAt(document.line(line), Math.max(0, x - this.textCol) + this.left) };
    }

    /** El título y el texto: `alto` filas de `interior` columnas. */
    draw(inner: number, height: number): string[] {
        const { theme } = this.options;
        const { document } = this;
        const line = (text = "") => text + " ".repeat(Math.max(0, inner - visibleWidth(text)));

        const figures = String(document.total).length;
        this.height = Math.max(1, height - TEXT_ROW);
        this.width = Math.max(1, inner - figures - 2);
        this.textCol = figures + 2;
        const { cursor } = document;
        const x = columnOf(document.line(cursor.line), cursor.col);
        if (this.followCursor) {
            this.up = Math.max(Math.min(this.up, cursor.line), cursor.line - this.height + 1);
            this.left = Math.max(Math.min(this.left, x), x - this.width + 1);
        }
        this.up = Math.max(0, Math.min(this.up, document.total - this.height));

        const body = Array.from({ length: this.height }, (_, i) => {
            const index = this.up + i;
            if (index >= document.total) {
                return line();
            }
            const num = String(index + 1).padStart(figures);
            const color = index === cursor.line ? "accent" : "dim";
            return line(`${theme.fg(color, num)}  ${this.paintLine(index)}`);
        });

        const marker = this.modified ? " ●" : "";
        // En un panel muy estrecho, solo la ruta.
        const place = texts().position(cursor.line + 1, x + 1);
        const position = visibleWidth(place) * 2 <= inner ? place : "";
        const spot = inner - visibleWidth(position) - 1 - visibleWidth(marker);
        const path = trim(escapeLine(this.options.path), Math.max(0, spot), "start");
        const gap = Math.max(1, inner - visibleWidth(path + marker + position));
        const title =
            inner < 4
                ? ""
                : theme.fg("accent", theme.bold(path)) +
                  theme.fg("warning", marker) +
                  " ".repeat(gap) +
                  theme.fg("dim", position);
        return [line(title), line(), ...body];
    }

    /** La ayuda, un aviso o lo que pregunta, en `ancho` columnas como mucho. */
    drawFooter(width: number) {
        const { theme } = this.options;
        const t = texts();
        if (this.question) {
            const { text, options, chosen } = this.question;
            const buttons = options.map((option) => ` ${t.options[option]} `);
            const busy = buttons.reduce((total, button) => total + visibleWidth(button) + 1, 0);
            this.buttons = [];
            if (busy >= width) {
                // Solo la opción elegida; las flechas enseñan las demás.
                return theme.fg("accent", trim(`‹${buttons[chosen]!}›`, width, "end"));
            }
            // Los botones importan más que la frase.
            const phrase = trim(text, Math.max(0, width - busy - 1), "end");
            let x = visibleWidth(phrase) + 1;
            const paintedItems = buttons.map((button, index) => {
                this.buttons.push({ from: x, upTo: x + visibleWidth(button), index });
                x += visibleWidth(button) + 1;
                return index === chosen
                    ? theme.bg("selectedBg", theme.fg("accent", theme.bold(button)))
                    : theme.fg("muted", button);
            });
            return `${theme.fg("warning", phrase)} ${paintedItems.join(" ")}`;
        }
        if (this.notice) {
            return theme.fg(this.notice.color, trim(escapeLine(this.notice.text), width, "end"));
        }
        return theme.fg("dim", trim(t.help, width, "end"));
    }

    private paintLine(index: number) {
        const { document, left, width } = this;
        const { cursor } = document;
        return paintLine({
            theme: this.options.theme,
            text: document.line(index),
            colored: this.colors[index],
            picked: document.pickedIn(index),
            cursor: this.focused && !this.question && index === cursor.line ? cursor.col : undefined,
            left,
            width,
        });
    }
}
