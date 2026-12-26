import { basename, dirname } from "node:path";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";

// Both forms of `texts().marker`: the language can change with one already written.
const MARKER = /\[(?:Image|Imagen) (\d+)\]/g;
const AT_END = /\[(?:Image|Imagen) (\d+)\]$/;
// How pi names the file where it saves the pasted image.
const PASTED = /^pi-clipboard-[\da-f-]{36}\.\w+$/;

/**
 * Whether what is about to be written in the chat is the path of an image pi has just saved.
 */
export function isPastedImage(text: string, temporary: string) {
    return dirname(text) === temporary && PASTED.test(basename(text));
}

/** The numbers of the images a text names, in order and without repeats. */
export function markersOf(text: string) {
    return [...new Set(Array.from(text.matchAll(MARKER), ([, num]) => Number(num)))];
}

/** Changes the markers for which `per` gives another text. */
export function changeMarkers(text: string, per: (num: number) => string | undefined) {
    return text.replace(MARKER, (marker, num) => per(Number(num)) ?? marker);
}

/** The marker ending right where the text ends: it is deleted whole. */
export function markerAtEnd(text: string) {
    const foundOne = AT_END.exec(text);
    return foundOne ? { num: Number(foundOne[1]), long: foundOne[0].length } : undefined;
}

/** The highest number already used in the conversation, so it is not repeated. */
export function lastMarker(entries: readonly SessionEntry[]) {
    let lastOne = 0;
    for (const entry of entries) {
        if (entry.type !== "message" || entry.message.role !== "user") {
            continue;
        }
        const { content } = entry.message;
        const texts =
            typeof content === "string"
                ? [content]
                : content.flatMap((part) => (part.type === "text" ? [part.text] : []));
        lastOne = Math.max(lastOne, ...texts.flatMap(markersOf));
    }
    return lastOne;
}
