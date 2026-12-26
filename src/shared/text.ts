import { visibleWidth } from "@earendil-works/pi-tui";

const segmenter = new Intl.Segmenter();

// Evita que secuencias ANSI o caracteres bidireccionales oculten o falseen
// en la terminal lo que se muestra al usuario.
export function escapeText(text: string) {
    return text.replace(/[\p{Cc}\p{Bidi_Control}]/gu, (c) =>
        c === "\n" || c === "\t"
            ? c
            : `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
    );
}

// Lo mismo para un texto que debe ocupar una sola línea.
export function escapeLine(text: string) {
    return escapeText(text).replace(/\n/g, "\\n").replace(/\t/g, "\\t");
}

// Deja el texto en `ancho` columnas con «…» en el lado recortado. Se recorta
// antes de pintar, así que el texto no debe llevar secuencias de color.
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
