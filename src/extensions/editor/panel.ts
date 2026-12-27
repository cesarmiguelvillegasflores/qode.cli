import type { Component, Focusable, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { visibleWidth } from "@earendil-works/pi-tui";
import type { Editor } from "../../shared/editor/editor.ts";
import { frameLines, frameSide } from "../../shared/frame.ts";

export const EDITOR_WIDTH = 120;

const MARGIN = 2;
// The two borders, the footer and its gap.
const FIXED_ROWS = 4;
// The share of the terminal it takes.
const HEIGHT = 0.85;

export interface Options {
    editor: Editor;
    terminalRows: () => number;
    border: (text: string) => string;
}

// The editor in its own panel, centered over the conversation.
export class Panel implements Component, Focusable {
    private readonly options: Options;
    // The first column of the text in the last drawing.
    private from = 0;

    constructor(options: Options) {
        this.options = options;
    }

    get focused() {
        return this.options.editor.focused;
    }

    set focused(value: boolean) {
        this.options.editor.focused = value;
    }

    invalidate() {
        this.options.editor.invalidate();
    }

    handleInput(data: string) {
        this.options.editor.handleInput(data);
    }

    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
        const { editor } = this.options;
        const x = event.x - this.from;
        if (event.type === "click" && event.button === "left" && event.y === event.height - 2) {
            editor.pressFooter(x);
            return { handled: true };
        }
        return editor.handleMouse({ ...event, x, y: event.y - 1 });
    }

    render(totalWidth: number) {
        const { editor, terminalRows, border } = this.options;
        const side = frameSide(totalWidth);
        const inside = totalWidth - 2 * side;
        const margin = Math.min(MARGIN, Math.floor(inside / 4));
        const inner = Math.max(1, inside - 2 * margin);
        const line = (text = "") =>
            " ".repeat(margin) + text + " ".repeat(Math.max(0, inside - margin - visibleWidth(text)));
        this.from = side + margin;
        const height = Math.floor(terminalRows() * HEIGHT) - FIXED_ROWS;
        return frameLines(
            [...editor.draw(inner, height).map(line), line(), line(editor.drawFooter(inner))],
            totalWidth,
            border,
        );
    }
}
