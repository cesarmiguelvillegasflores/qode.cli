import { getMarkdownTheme } from "@earendil-works/pi-coding-agent";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { Markdown, getKeybindings, matchesKey, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import type { Component, MarkdownTheme, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { frameLines, frameSide } from "../../shared/frame.ts";
import { escapeText, trim } from "../../shared/text.ts";

export const READER_WIDTH = 100;

const MARGIN = 3;
// The share of the terminal it takes.
const HEIGHT = 0.85;
// The borders, the title, the note, the help and the empty rows between them.
const FIXED_ROWS = 8;
const WHEEL = 3;

export interface ReaderOptions {
    title: string;
    // Under the title, such as that it cannot be changed.
    note: string;
    help: string;
    // Markdown.
    text: string;
    theme: Theme;
    terminalRows: () => number;
    redraw: () => void;
    close: () => void;
    markdown?: MarkdownTheme;
}

// A text to be read in a panel: wrapped to its width and scrolled, never edited.
export class Reader implements Component {
    readonly #options: ReaderOptions;
    readonly #body: Markdown;
    #from = 0;
    // From the last drawing.
    #height = 1;
    #total = 0;

    constructor(options: ReaderOptions) {
        this.#options = options;
        this.#body = new Markdown(escapeText(options.text), 0, 0, options.markdown ?? getMarkdownTheme());
    }

    invalidate() {
        this.#body.invalidate();
    }

    #move(rows: number) {
        this.#from = Math.max(0, Math.min(this.#from + rows, this.#total - this.#height));
        this.#options.redraw();
    }

    handleInput(data: string) {
        const keys = getKeybindings();
        if (keys.matches(data, "tui.select.cancel") || data === "q") {
            this.#options.close();
        } else if (keys.matches(data, "tui.select.up") || data === "k") {
            this.#move(-1);
        } else if (keys.matches(data, "tui.select.down") || data === "j") {
            this.#move(1);
        } else if (matchesKey(data, "pageUp")) {
            this.#move(1 - this.#height);
        } else if (matchesKey(data, "pageDown") || data === " ") {
            this.#move(this.#height - 1);
        } else if (matchesKey(data, "home")) {
            this.#move(-this.#total);
        } else if (matchesKey(data, "end")) {
            this.#move(this.#total);
        }
    }

    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (event.type === "wheel" && event.wheelDelta) {
            this.#move(Math.sign(event.wheelDelta) * WHEEL);
        }
        return { handled: true };
    }

    render(width: number) {
        const { theme, title, note, help, terminalRows } = this.#options;
        const side = frameSide(width);
        const inside = width - 2 * side;
        const margin = Math.min(MARGIN, Math.floor(inside / 4));
        const inner = Math.max(1, inside - 2 * margin);
        const line = (text = "") =>
            " ".repeat(margin) + text + " ".repeat(Math.max(0, inside - margin - visibleWidth(text)));

        const notes = wrapTextWithAnsi(theme.fg("muted", note), inner);
        const body = this.#body.render(inner);
        this.#total = body.length;
        this.#height = Math.max(1, Math.floor(terminalRows() * HEIGHT) - FIXED_ROWS - notes.length);
        this.#from = Math.max(0, Math.min(this.#from, this.#total - this.#height));
        const seen = body.slice(this.#from, this.#from + this.#height);
        const place = this.#total > this.#height ? `${this.#from + seen.length}/${this.#total}` : "";
        const footer = trim(help, Math.max(0, inner - place.length - 1), "end");
        const gap = " ".repeat(Math.max(1, inner - visibleWidth(footer) - place.length));

        return frameLines(
            [
                line(),
                line(theme.fg("accent", theme.bold(trim(title, inner, "end")))),
                ...notes.map(line),
                line(),
                ...seen.map(line),
                line(),
                line(theme.fg("dim", footer + gap + place)),
            ],
            width,
            (text) => theme.fg("borderAccent", text),
        );
    }
}
