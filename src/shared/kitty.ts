import type { TUI } from "@earendil-works/pi-tui";
import { wrapMethod } from "./wrap.ts";

// Images with kitty's Unicode placeholders: the image goes where these characters are, so it is
// moved, covered and scrolled like text. The row and the column of each are told by a combining
// mark, and the image by the color.

const PLACEHOLDER = "\u{10EEEE}";
// Kitty's marks, in its order: the one at n stands for row or column n.
const MARKS = [
    0x305, 0x30d, 0x30e, 0x310, 0x312, 0x33d, 0x33e, 0x33f, 0x346, 0x34a, 0x34b, 0x34c, 0x350, 0x351, 0x352,
    0x357, 0x35b, 0x363, 0x364, 0x365, 0x366, 0x367, 0x368, 0x369, 0x36a, 0x36b, 0x36c, 0x36d, 0x36e, 0x36f,
    0x483, 0x484, 0x485, 0x486, 0x487, 0x592, 0x593, 0x594, 0x595,
].map((code) => String.fromCodePoint(code));
/** The most rows or columns an image can take. */
export const MOST_CELLS = MARKS.length;
// Away from the ids pi gives its own images.
const FIRST_ID = 0x51a000;
const CHUNK = 4096;

export function placeholders(id: number, columns: number, rows: number): string[] {
    const color = `\x1b[38;2;${(id >> 16) & 255};${(id >> 8) & 255};${id & 255}m`;
    return Array.from({ length: rows }, (_, row) => {
        const cells = Array.from({ length: columns }, (_, col) => PLACEHOLDER + MARKS[row]! + MARKS[col]!);
        return `${color}${cells.join("")}\x1b[39m`;
    });
}

// A PNG, or raw RGBA pixels with their size.
export type Source = { png: Buffer } | { rgba: Buffer; width: number; height: number };

// What sends an image to the terminal and gives it a size in cells, without showing it. Kitty
// fits it in them without stretching it.
export function transmission(id: number, source: Source, columns: number, rows: number) {
    const isPng = "png" in source;
    const format = isPng ? "f=100," : `f=32,s=${source.width},v=${source.height},`;
    const data = (isPng ? source.png : source.rgba).toString("base64");
    let sequence = "";
    for (let from = 0; from < data.length; from += CHUNK) {
        const more = from + CHUNK < data.length ? 1 : 0;
        const keys = from === 0 ? `a=T,U=1,${format}c=${columns},r=${rows},i=${id},q=2,` : "q=2,";
        sequence += `\x1b_G${keys}m=${more};${data.slice(from, from + CHUNK)}\x1b\\`;
    }
    return sequence;
}

interface Images {
    // Those ever drawn, ready to be sent again.
    drawn: Map<string, { id: number; sequence: string }>;
    // Those the terminal has, those of this frame, and the full redraws there were when sending.
    sent: Set<string>;
    used: Set<string>;
    redraws: number;
}

const terminals = new WeakMap<TUI, Images>();
let nextId = FIRST_ID;

function imagesOf(tui: TUI) {
    let images = terminals.get(tui);
    if (!images) {
        images = { drawn: new Map(), sent: new Set(), used: new Set(), redraws: 0 };
        terminals.set(tui, images);
        const { sent } = images;
        // Pi stops and starts again around other programs, which clears the screen.
        wrapMethod(tui, "start", (start) => (...args: Parameters<TUI["start"]>) => {
            sent.clear();
            return start(...args);
        });
    }
    return images;
}

// After the frame is written: a full redraw clears the screen, and with it the images.
function send(tui: TUI, images: Images) {
    if (images.redraws !== tui.fullRedraws) {
        images.redraws = tui.fullRedraws;
        images.sent.clear();
    }
    for (const key of images.used) {
        if (!images.sent.has(key)) {
            tui.terminal.write(images.drawn.get(key)!.sequence);
            images.sent.add(key);
        }
    }
    images.used.clear();
}

/**
 * The lines where an image goes in the frame being drawn, sending it to the terminal if it does
 * not have it. `key` names what `source` gives, so it is asked for once.
 */
export function imageLines(tui: TUI, key: string, columns: number, rows: number, source: () => Source) {
    const images = imagesOf(tui);
    const full = `${key} ${columns}×${rows}`;
    let known = images.drawn.get(full);
    if (!known) {
        const id = nextId++;
        known = { id, sequence: transmission(id, source(), columns, rows) };
        images.drawn.set(full, known);
    }
    if (images.used.size === 0) {
        queueMicrotask(() => send(tui, images));
    }
    images.used.add(full);
    return placeholders(known.id, columns, rows);
}
