import type { Component, Focusable, OverlayOptions, TUI, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { frameLines, frameSide } from "../frame.ts";
import type { Tail } from "../frame.ts";
import { makeTransparent } from "../transparency.ts";
import { noQuestions } from "../tui.ts";
import type { Zone } from "../zones.ts";
import { TRAVEL_FRAME } from "./layer.ts";
import type { Screen } from "./motion.ts";

// How long it takes to come out of null to its full size.
export const SPROUT_DURATION = 180;
// Columns between the left border and the tail, if null is not stuck to a side.
const BUBBLE_TAIL = 3;
// What it measures when it starts coming out.
const INITIAL_WIDTH = 12;
const INITIAL_HEIGHT = 3;
// Rows the content has at least, even if the balloon covers null.
const MIN_ROWS = 3;
// The two sides of the border.
const BORDERS = 2;
// Row 0 belongs to the top bar.
const BAR_ROWS = 1;

// Where a balloon coming out of null fits.
export interface Spot {
    // The tail, in balloon columns.
    tail: Tail;
    col: number;
    width: number;
    maxHeight: number;
}

// Above null or below, wherever there is more room, with the tail over its center.
export function bubbleSpot(nullValue: Zone, screen: Screen, desiredWidth: number): Spot {
    const above = nullValue.row - BAR_ROWS;
    const underneath = screen.rows - (nullValue.row + nullValue.height);
    const up = above >= underneath;
    const width = Math.min(desiredWidth, screen.columnCount);
    const middle = nullValue.col + Math.floor(nullValue.width / 2);
    const col = Math.max(0, Math.min(middle - BUBBLE_TAIL, screen.columnCount - width));
    return {
        // The balloon is above: the tail comes out below.
        tail: { side: up ? "down" : "up", col: middle - col },
        col,
        width,
        maxHeight: Math.max(MIN_ROWS + 2, up ? above : underneath),
    };
}

// What a balloon of `width` by `height` measures when it has come out partway (0 to 1), without
// the tail moving from its screen column.
export function sprout(spot: Spot, height: number, progress: number) {
    const soft = 1 - (1 - Math.max(0, Math.min(1, progress))) ** 3;
    const between = (initial: number, end: number) =>
        Math.round(Math.min(initial, end) + (end - Math.min(initial, end)) * soft);
    const width = between(INITIAL_WIDTH, spot.width);
    const tail = Math.max(1, Math.min(Math.round((spot.tail.col * width) / spot.width), width - 2));
    return {
        width,
        height: between(INITIAL_HEIGHT, height),
        col: Math.max(0, spot.col + spot.tail.col - tail),
        tail: { ...spot.tail, col: tail },
    };
}

// What goes inside the balloon. The pointer's rows reach it counted from its first line.
export interface Content extends Focusable {
    // The columns it wants, without the borders; may change.
    readonly width: number;
    // Lines of exactly `width` columns; at most `height`, which is 3 or more.
    draw(width: number, height: number): string[];
    handleInput(data: string): void;
    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined;
}

export interface SpeechBubbleOptions {
    tui: TUI;
    content: Content;
    // Where it comes out of. Asked on each frame: null or the terminal change.
    nullValue: () => Zone;
    border: (text: string) => string;
}

// A balloon that comes out of null, wherever it is, and takes the keyboard: for what is chosen
// or typed while talking to it. The one for explanations, which is only read and travels with
// null, is balloon.ts.
export class SpeechBubble implements Component, Focusable {
    // Those of its overlay: pi keeps them by reference and reads them on each frame, so the
    // balloon follows null.
    readonly options: OverlayOptions;
    private readonly o: SpeechBubbleOptions;
    private readonly beginning = Date.now();
    private clock: ReturnType<typeof setInterval> | undefined;
    // The rows drawn last time.
    private height = 0;

    constructor(options: SpeechBubbleOptions) {
        this.o = options;
        // Outside the borders the conversation is seen.
        makeTransparent(options.tui);
        const measures = () => sprout(this.spot(), this.height, this.progress());
        const row = () => this.row();
        this.options = {
            visible: noQuestions(options.tui),
            get width() {
                return measures().width;
            },
            get col() {
                return measures().col;
            },
            get row() {
                return row();
            },
        };
        this.clock = setInterval(() => {
            if (this.progress() >= 1) {
                this.dispose();
            }
            options.tui.requestRender();
        }, TRAVEL_FRAME);
        this.clock.unref();
    }

    get focused() {
        return this.o.content.focused;
    }

    set focused(value: boolean) {
        this.o.content.focused = value;
    }

    invalidate() {}

    dispose() {
        clearInterval(this.clock);
        this.clock = undefined;
    }

    // `width` is what its options give.
    render(width: number) {
        const spot = this.spot();
        const inner = (total: number) => total - 2 * frameSide(total);
        const lines = this.o.content.draw(inner(spot.width), spot.maxHeight - 2);
        const { height, tail } = sprout(spot, lines.length + 2, this.progress());
        // While it comes out it is empty: the content does not fit until the end.
        const inside =
            width === spot.width && height === lines.length + 2
                ? lines
                : Array<string>(Math.max(0, height - 2)).fill(" ".repeat(inner(width)));
        this.height = inside.length + 2;
        return frameLines(inside, width, this.o.border, tail);
    }

    handleInput(data: string) {
        this.o.content.handleInput(data);
    }

    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (this.progress() < 1) {
            return undefined;
        }
        const side = frameSide(event.width);
        return this.o.content.handleMouse({ ...event, x: event.x - side, y: event.y - 1 });
    }

    private progress() {
        return Math.min(1, (Date.now() - this.beginning) / SPROUT_DURATION);
    }

    private spot() {
        const { rows, columns } = this.o.tui.terminal;
        return bubbleSpot(
            this.o.nullValue(),
            { rows: rows, columnCount: columns },
            this.o.content.width + BORDERS,
        );
    }

    // Stuck to null on the tail's side.
    private row() {
        const nullValue = this.o.nullValue();
        return this.spot().tail.side === "down"
            ? Math.max(0, nullValue.row - this.height)
            : nullValue.row + nullValue.height;
    }
}
