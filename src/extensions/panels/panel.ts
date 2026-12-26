import type { Theme } from "@earendil-works/pi-coding-agent";
import { Container, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { frameLines, frameSide } from "../../shared/frame.ts";
import { adapt, windowInfo } from "./content.ts";
import type { Row } from "./content.ts";
import { texts } from "./texts.ts";

// Space between the border and the menu on each side.
const MARGIN = 2;
// With fewer rows the padding inside and outside the panel is removed.
const ROWS_WITH_PADDING = 16;
const CLOSE = "esc";

export interface Options {
    menu: Component;
    // For pi's menus that show none.
    title?: string | undefined;
    // Whether Esc closes it.
    getsClosed: boolean;
    // The active one on each frame: it can change with the menu open.
    topic: () => Theme;
    terminalRows: () => number;
    border: (text: string) => string;
}

// Draws a pi menu inside the panel. It does not receive focus: the keys go straight to the
// menu, as when it takes the editor's place.
export class Panel implements Component {
    private readonly options: Options;
    // A container knows how to pass the mouse to the menu; pi does not export how to do it.
    private readonly box = new Container();
    private rows: Row[] = [];
    // Rows of the panel above the menu's first one.
    private above = 0;
    private height = 0;
    private width = 0;
    private menuHeight = 0;

    constructor(options: Options) {
        this.options = options;
        this.box.addChild(options.menu);
    }

    // Pi invalidates the menu where it is mounted.
    invalidate() {}

    render(width: number) {
        const { title, getsClosed, terminalRows, border } = this.options;
        const theme = this.options.topic();
        const inner = this.inner(width);
        const lines = this.box.render(inner);
        const content = adapt(lines);
        if (title !== undefined) {
            content.unshift({ text: theme.fg("accent", theme.bold(title)) }, { text: "" });
        }
        const first = content[0];
        if (getsClosed && first && !first.chosen) {
            const text = first.text.trimEnd();
            const isFree = inner - visibleWidth(text) - CLOSE.length;
            if (isFree > 0) {
                first.text = text + " ".repeat(isFree) + theme.fg("muted", CLOSE);
            }
        }

        const padding = terminalRows() < ROWS_WITH_PADDING ? 0 : 1;
        this.above = 1 + padding;
        // When filtering, pi's menu shrinks: the panel does not, so it does not jump.
        const maximum = Math.max(1, terminalRows() - 2 - 4 * padding);
        this.height = Math.min(
            maximum,
            Math.max(content.length, width === this.width ? this.height : 0),
        );
        this.width = width;
        this.menuHeight = lines.length;

        const { rows, before, after } = windowInfo(content, this.height);
        const notice = (text: string): Row => ({ text: theme.fg("dim", text) });
        this.rows = [
            ...(before ? [notice(`↑ ${texts().more(before)}`)] : []),
            ...rows,
            ...(after ? [notice(`↓ ${texts().more(after)}`)] : []),
        ];
        const blank: Row = { text: "" };
        const inside = width - 2 * frameSide(width);
        const paintedOnes = [
            ...Array<Row>(padding).fill(blank),
            ...this.rows,
            ...Array<Row>(this.height - this.rows.length + padding).fill(blank),
        ].map((row) => paint(row, inside, this.margin(width), theme));
        return frameLines(paintedOnes, width, border);
    }

    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
        const origin = this.rows[event.y - this.above]?.origin;
        const x = event.x - frameSide(event.width) - this.margin(event.width);
        const inner = this.inner(event.width);
        if (origin === undefined || x < 0 || x >= inner) {
            return { handled: true };
        }
        const result = this.box.handleMouse({
            ...event,
            x,
            y: origin,
            width: inner,
            height: this.menuHeight,
        });
        if (!result) {
            return { handled: true };
        }
        // Pi would give the panel focus: the menu already has it.
        const { focus: _focus, ...rest } = result;
        return rest;
    }

    private margin(width: number) {
        return frameSide(width) === 0 ? 0 : MARGIN;
    }

    private inner(width: number) {
        return Math.max(1, width - 2 * (frameSide(width) + this.margin(width)));
    }
}

function paint({ text, chosen }: Row, width: number, margin: number, theme: Theme) {
    const inner = Math.max(1, width - 2 * margin);
    const trimmed = visibleWidth(text) > inner ? truncateToWidth(text, inner, "") : text;
    const side = " ".repeat(margin);
    const filler = " ".repeat(Math.max(0, inner - visibleWidth(trimmed)));
    if (!chosen) {
        return side + trimmed + filler + side;
    }
    // The mark and the background do not touch the border.
    const marker = margin > 0 ? theme.fg("accent", "▌") : "";
    const gap = " ".repeat(Math.max(0, margin - 1));
    const row = marker + trimmed + filler + side.slice(gap.length);
    return gap + withBackground(row, theme.getBgAnsi("selectedBg")) + gap;
}

// Pi's menus remove the background when a color ends: it is put back.
function withBackground(line: string, background: string) {
    return `${background}${line.replace(/\x1b\[(?:0|49|0;[\d;]*)?m/g, (remove) => remove + background)}\x1b[49m`;
}
