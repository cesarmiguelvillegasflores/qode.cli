import { stripTerminalSequences } from "@earendil-works/pi-tui";
import type { EditorComponent, TuiMouseEvent } from "@earendil-works/pi-tui";
import { wrapMethod } from "../../shared/wrap.ts";

// Columns on each side: the border and a space of padding.
export const SIDE = 2;
// With fewer, the sides would take too much room from the text.
const MIN_WIDTH = 20;

type Paint = (text: string) => string;

const isRule = (line: string | undefined) =>
    line !== undefined && stripTerminalSequences(line).startsWith("─");

// Closes the sides of what pi's editor draws between two rules, in `width - 2 * SIDE` columns.
// The suggestions go below the second one, without a box. Returns undefined if it does not have
// that shape: it is another extension's editor, with its own drawing.
export function fit(lines: readonly string[], border: Paint): string[] | undefined {
    // From the end: the text can also have a line with rules, but the suggestions cannot.
    const background = lines.findLastIndex(isRule);
    if (background <= 0 || !isRule(lines[0])) {
        return undefined;
    }
    return lines.map((line, i) => {
        if (i === 0) {
            return border("╭─") + line + border("─╮");
        }
        if (i === background) {
            return border("╰─") + line + border("─╯");
        }
        return i < background ? `${border("│")} ${line} ${border("│")}` : `  ${line}  `;
    });
}

// Gives the editor full borders. Returns how to remove them.
export function setBox(editor: EditorComponent): () => void {
    let fitted = false;
    const removeDrawing = wrapMethod(editor, "render", (draw) => (width) => {
        const lines =
            width < MIN_WIDTH
                ? undefined
                : fit(draw(width - 2 * SIDE), (text) => editor.borderColor?.(text) ?? text);
        fitted = lines !== undefined;
        return lines ?? draw(width);
    });
    const removeMouse = wrapMethod(editor, "handleMouse", (handleEvent) => (event: TuiMouseEvent) =>
        handleEvent(
            fitted
                ? { ...event, x: Math.max(0, event.x - SIDE), width: event.width - 2 * SIDE }
                : event,
        ),
    );
    return () => {
        removeDrawing();
        removeMouse();
    };
}
