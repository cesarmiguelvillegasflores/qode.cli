import { visibleWidth } from "@earendil-works/pi-tui";

const segmenter = new Intl.Segmenter();

// Keeps ANSI sequences or bidirectional characters from hiding or faking in the terminal what
// is shown to the user.
export function escapeText(text: string) {
    return text.replace(/[\p{Cc}\p{Bidi_Control}]/gu, (c) =>
        c === "\n" || c === "\t"
            ? c
            : `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
    );
}

// The same for a text that must take a single line.
export function escapeLine(text: string) {
    return escapeText(text).replace(/\n/g, "\\n").replace(/\t/g, "\\t");
}

// Leaves the text in `width` columns with "…" on the trimmed side. It is trimmed before
// painting, so the text must not carry color sequences.
export function trim(text: string, width: number, from: "start" | "end") {
    if (visibleWidth(text) <= width) {
        return text;
    }
    if (width < 1) {
        return "";
    }
    const letters = Array.from(segmenter.segment(text), (s) => s.segment);
    while (letters.length > 0 && visibleWidth(letters.join("")) > width - 1) {
        if (from === "start") {
            letters.shift();
        } else {
            letters.pop();
        }
    }
    return from === "start" ? `…${letters.join("")}` : `${letters.join("")}…`;
}
