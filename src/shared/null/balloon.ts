import { visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import { RULE_RIGHT, RULE_LEFT, frameRules } from "../frame.ts";
import type { Tail } from "../frame.ts";
import { escapeText } from "../text.ts";

type Color = "borderAccent" | "accent" | "text" | "muted" | "dim";
export type Paint = (color: Color, text: string) => string;

// The most the text measures, so the balloon can be read at a glance.
export const TEXT_WIDTH = 40;

// The balloon row where the tail pointing at the mascot goes.
export const TAIL_ROW = 2;

// Minimum columns between the help and the count.
export const GAP = 2;

// The balloon's footer: the key help on the left and the count (e.g. the step number) on the
// right. `width` is what it measures at least, so the balloon does not change size between
// steps with different footers.
export interface Footer {
    // Parts separated by " · ", like "enter next · ← back".
    help: string;
    counter: string;
    width?: number;
    // The action of each part of the help, in order, for whoever lets them be pressed with the
    // pointer (undefined: it is not a button). Without actions, nothing can be pressed.
    actions?: readonly (string | undefined)[];
}

const SEPARATOR = " · ";

// A part of the footer on its line: what it says, at which column it starts and, if it is a
// button, what it does.
export interface Chunk {
    text: string;
    col: number;
    action?: string;
}

// A button of the balloon, in the coordinates of its lines.
export interface BalloonButton {
    row: number;
    col: number;
    width: number;
    action: string;
}

// The footer in lines of `width` columns: the parts of the help one after another and, if they
// do not fit, on several lines, without splitting a part unless it does not fit on its own (a
// narrow balloon is when it is needed most); the count to the right of the last one if it fits,
// or below.
export function buildFooter({ help, counter, actions }: Footer, width: number): Chunk[][] {
    // Each part, split into words if it does not fit on a line by itself.
    const pieces: { text: string; action?: string; continues: boolean }[] = [];
    (help === "" ? [] : help.split(SEPARATOR)).forEach((chunk, i) => {
        const action = actions?.[i];
        const parts = visibleWidth(chunk) <= width ? [chunk] : wrapTextWithAnsi(chunk, width);
        parts.forEach((text, j) =>
            pieces.push({ text, continues: j > 0, ...(action !== undefined && { action }) }),
        );
    });
    const lines: Chunk[][] = [];
    let line: Chunk[] = [];
    let used = 0;
    for (const { text, action, continues } of pieces) {
        const joining = line.length === 0 ? "" : continues ? " " : SEPARATOR;
        if (line.length > 0 && used + visibleWidth(joining) + visibleWidth(text) > width) {
            lines.push(line);
            line = [];
            used = 0;
        }
        if (line.length > 0) {
            const separation = continues ? " " : SEPARATOR;
            line.push({ text: separation, col: used });
            used += visibleWidth(separation);
        }
        line.push({ text, col: used, ...(action !== undefined && { action }) });
        used += visibleWidth(text);
    }
    if (counter !== "" && visibleWidth(counter) <= width) {
        const inLast = line.length === 0 || used + GAP + visibleWidth(counter) <= width;
        if (!inLast) {
            lines.push(line);
            line = [];
        }
        line.push({ text: counter, col: width - visibleWidth(counter) });
    }
    if (line.length > 0) {
        lines.push(line);
    }
    return lines;
}

// A footer line with its parts in their column, painted with `paint`.
function combine(chunks: Chunk[], paint: (chunk: Chunk) => string) {
    let text = "";
    let col = 0;
    for (const chunk of chunks) {
        text += " ".repeat(Math.max(0, chunk.col - col)) + paint(chunk);
        col = chunk.col + visibleWidth(chunk.text);
    }
    return { text, measure: col };
}

// The footer's lines, without color.
export function footerLines(footer: Footer, width: number): string[] {
    return buildFooter(footer, width).map((chunks) => combine(chunks, ({ text }) => text).text);
}

// The mascot's balloon, with a rounded border: the text in a width of at most `textWidth` or
// the footer's (or what `columns` leaves), a blank line and the footer. The first column is the
// tail (◀) towards the mascot, on its left, unless `tail` puts it on the top or bottom border.
// No line exceeds `columns`.
export function drawBalloon(
    text: string,
    footer: Footer,
    columnCount: number,
    paint: Paint,
    textWidth = TEXT_WIDTH,
    extras: {
        // null has the keyboard: the border and the footer stand out.
        highlighted?: boolean;
        // Filled with where the footer's buttons end up.
        buttons?: BalloonButton[];
        tail?: Tail;
    } = {},
): string[] {
    const { highlighted = false, buttons, tail } = extras;
    // In some languages the footer does not fit in `TEXT_WIDTH`: the balloon widens.
    const footerWidth = Math.max(
        footer.width ?? 0,
        visibleWidth(footer.help) + GAP + visibleWidth(footer.counter),
    );
    // The tail, the two borders and a space on each side.
    const available = Math.min(Math.max(textWidth, footerWidth), columnCount - 5);
    if (available < 1) {
        return [];
    }
    const lines = wrapTextWithAnsi(escapeText(text).replace(/\s+/g, " "), available);
    const width = Math.min(available, Math.max(...lines.map(visibleWidth), footerWidth));
    const footerColor: Color = highlighted ? "accent" : "dim";
    // The buttons, brighter than the rest of the footer, to show that they can be pressed.
    const buttonColor: Color = highlighted ? "accent" : "muted";

    const border = (text: string) => paint(highlighted ? "accent" : "borderAccent", text);
    const row = (content: string, measure: number) =>
        border(`${RULE_LEFT} `) + content + " ".repeat(Math.max(0, width - measure)) + border(` ${RULE_RIGHT}`);
    // The borders and a space on each side.
    const { up, down } = frameRules(width + 4, border, tail);
    const body = [
        up,
        ...lines.map((line) => row(paint("text", line), visibleWidth(line))),
        row("", 0),
        ...buildFooter(footer, width).map((chunks) => {
            const { text, measure } = combine(chunks, ({ text, action }) =>
                paint(action === undefined ? footerColor : buttonColor, text),
            );
            return row(text, measure);
        }),
        down,
    ];
    if (buttons) {
        // After the top border, the text and the blank line; each line starts with the tail (or
        // its gap) if it goes on the left, the rule and a space.
        const before = tail ? 2 : 3;
        const first = 1 + lines.length + 1;
        buildFooter(footer, width).forEach((chunks, i) => {
            for (const { text, col, action } of chunks) {
                if (action !== undefined) {
                    buttons.push({ row: first + i, col: before + col, width: visibleWidth(text), action });
                }
            }
        });
    }
    if (tail) {
        return body;
    }
    return body.map((line, i) => (i === TAIL_ROW ? border("◀") : " ") + line);
}
