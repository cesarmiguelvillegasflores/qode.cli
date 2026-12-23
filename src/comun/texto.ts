import { visibleWidth } from "@earendil-works/pi-tui";

const segmentador = new Intl.Segmenter();

// Evita que secuencias ANSI o caracteres bidireccionales oculten o falseen
// en la terminal lo que se muestra al usuario.
export function escapar(texto: string) {
    return texto.replace(/[\p{Cc}\p{Bidi_Control}]/gu, (c) =>
        c === "\n" || c === "\t"
            ? c
            : `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
    );
}

// Lo mismo para un texto que debe ocupar una sola línea.
export function escaparLinea(texto: string) {
    return escapar(texto).replace(/\n/g, "\\n").replace(/\t/g, "\\t");
}

// Deja el texto en `ancho` columnas con «…» en el lado recortado. Se recorta
// antes de pintar, así que el texto no debe llevar secuencias de color.
export function recortar(texto: string, ancho: number, desde: "inicio" | "final") {
    if (visibleWidth(texto) <= ancho) {
        return texto;
    }
    if (ancho < 1) {
        return "";
    }
    const letras = Array.from(segmentador.segment(texto), (s) => s.segment);
    while (letras.length > 0 && visibleWidth(letras.join("")) > ancho - 1) {
        if (desde === "inicio") {
            letras.shift();
        } else {
            letras.pop();
        }
    }
    return desde === "inicio" ? `…${letras.join("")}` : `${letras.join("")}…`;
}
