import { basename, dirname } from "node:path";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";

// Las dos formas de `textos().marca`: el idioma puede cambiar con una ya escrita.
const MARKER = /\[(?:Image|Imagen) (\d+)\]/g;
const AT_END = /\[(?:Image|Imagen) (\d+)\]$/;
// Como llama Pi al archivo donde guarda la imagen pegada.
const PASTED = /^pi-clipboard-[\da-f-]{36}\.\w+$/;

/** Si lo que se va a escribir en el chat es la ruta de una imagen que Pi acaba de guardar. */
export function isPastedImage(text: string, temporary: string) {
    return dirname(text) === temporary && PASTED.test(basename(text));
}

/** Los números de las imágenes que nombra un texto, en orden y sin repetir. */
export function markersOf(text: string) {
    return [...new Set(Array.from(text.matchAll(MARKER), ([, num]) => Number(num)))];
}

/** Cambia las marcas para las que `por` da otro texto. */
export function changeMarkers(text: string, per: (num: number) => string | undefined) {
    return text.replace(MARKER, (marker, num) => per(Number(num)) ?? marker);
}

/** La marca que acaba justo donde acaba el texto: se borra entera. */
export function markerAtEnd(text: string) {
    const foundOne = AT_END.exec(text);
    return foundOne ? { num: Number(foundOne[1]), long: foundOne[0].length } : undefined;
}

/** El número más alto que ya se usó en la conversación, para no repetirlo. */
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
