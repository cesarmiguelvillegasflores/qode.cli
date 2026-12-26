import { DynamicBorder } from "@earendil-works/pi-coding-agent";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { Spacer, Text, matchesKey, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, Container } from "@earendil-works/pi-tui";
import { wrapMethod } from "../../shared/wrap.ts";
import { texts } from "./texts.ts";

export interface Limits {
    /** The rows it can take now. */
    height: () => number;
    topic: () => Theme;
}

// What is only read, as opposed to the list or field one answers with.
const isReadable = (child: Component) =>
    child instanceof Text || child instanceof Spacer || child instanceof DynamicBorder;

const blank = (line: string) => visibleWidth(line.trim()) === 0;

/**
 * Makes a question fit on the screen. Pi draws it whole and cuts off the bottom: with a long
 * command, the options were left out. Here they stay fixed and what comes before scrolls, as
 * one must be able to read it all to approve it.
 */
export function clamp(question: Container, { height, topic }: Limits) {
    let from = 0;
    // What is seen of what scrolls, and how far down it can go; 0 if it all fits.
    let page = 1;
    let cap = 0;
    // Which of pi's lines each row comes from, for the mouse.
    let origins: (number | undefined)[] = [];

    const move = (rows: number) => {
        from = Math.max(0, Math.min(from + rows, cap));
    };

    wrapMethod(question, "render", (draw) => (width) => {
        const lines = draw(width);
        const maximum = height();
        const reply = question.children.findIndex((child) => !isReadable(child));
        const overflows = lines.length > maximum && reply > 0;
        // Pi keeps the page keys if the menu does not say they are its own.
        Object.assign(question, { capturesViewportInput: overflows });
        if (!overflows) {
            from = 0;
            cap = 0;
            origins = [];
            return lines;
        }

        const footerHeight = question.children
            .slice(reply)
            .reduce((total, child) => total + child.render(width).length, 0);
        const cutPoint = lines.length - footerHeight;
        // The top border does not scroll, nor do the empty lines around the text count.
        let start = 1;
        let end = cutPoint;
        while (start < end && blank(lines[start]!)) {
            start++;
        }
        while (end > start && blank(lines[end - 1]!)) {
            end--;
        }
        let footer = Array.from({ length: footerHeight }, (_, i) => cutPoint + i);
        // The border, the notice and an empty line before the options.
        const FIXED_ONES = 3;
        if (maximum - FIXED_ONES - footer.length < FIXED_ONES) {
            footer = footer.filter((i) => !blank(lines[i]!));
        }
        page = Math.max(1, Math.min(maximum - FIXED_ONES - footer.length, end - start));
        cap = end - start - page;
        move(0);

        const views = Array.from({ length: page }, (_, i) => start + from + i);
        origins = [0, ...views, undefined, undefined, ...footer];
        const notice = ` ${texts().part(from + 1, from + page, end - start)}`;
        return [
            lines[0]!,
            ...views.map((i) => lines[i]!),
            topic().fg("warning", truncateToWidth(notice, width, "…")),
            "",
            ...footer.map((i) => lines[i]!),
        ];
    });

    wrapMethod(question as Component, "handleInput", (handleEvent) => (data) => {
        if (cap > 0) {
            // One row of the previous page serves as a reference.
            const jump = Math.max(1, page - 1);
            const rows = matchesKey(data, "pageUp")
                ? -jump
                : matchesKey(data, "pageDown")
                  ? jump
                  : matchesKey(data, "shift+up")
                    ? -1
                    : matchesKey(data, "shift+down")
                      ? 1
                      : undefined;
            if (rows !== undefined) {
                move(rows);
                return;
            }
        }
        handleEvent(data);
    });

    wrapMethod(question as Component, "handleMouse", (handleEvent) => (event) => {
        if (cap === 0) {
            return handleEvent(event);
        }
        if (event.type === "wheel") {
            move(event.wheelDelta ?? 0);
            return { handled: true };
        }
        const y = origins[event.y];
        return y === undefined ? undefined : handleEvent({ ...event, y });
    });
}
