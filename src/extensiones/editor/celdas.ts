import { visibleWidth } from "@earendil-works/pi-tui";

const segmentador = new Intl.Segmenter();
const TABULADOR = 4;

// Un carácter de los que ve el usuario, con lo que ocupa en la terminal.
export interface Celda {
    // Posiciones en el texto de la línea.
    desde: number;
    hasta: number;
    // Columna en la que empieza y cuántas ocupa.
    x: number;
    ancho: number;
    texto: string;
}

/**
 * Cambia los caracteres de control por su dibujo (␛) y los que falsean el orden del
 * texto por �, para que no hagan nada en la terminal. No cambia la longitud, así
 * que las posiciones siguen valiendo. Deja los tabuladores.
 */
export function mostrable(texto: string) {
    return texto.replace(/[\p{Cc}\p{Bidi_Control}]/gu, (c) => {
        const codigo = c.charCodeAt(0);
        if (c === "\t") return c;
        if (codigo < 0x20) return String.fromCharCode(0x2400 + codigo);
        return codigo === 0x7f ? "␡" : "�";
    });
}

export function celdasDe(texto: string): Celda[] {
    let x = 0;
    return Array.from(segmentador.segment(mostrable(texto)), ({ segment, index }) => {
        const ancho = segment === "\t" ? TABULADOR - (x % TABULADOR) : visibleWidth(segment);
        const celda = {
            desde: index,
            hasta: index + segment.length,
            x,
            ancho,
            texto: segment === "\t" ? " ".repeat(ancho) : segment,
        };
        x += ancho;
        return celda;
    });
}

/** La columna de la terminal en la que cae una posición del texto. */
export function columnaDe(texto: string, posicion: number) {
    const celdas = celdasDe(texto);
    const celda = celdas.find(({ hasta }) => hasta > posicion);
    const ultima = celdas.at(-1);
    return celda ? celda.x : ultima ? ultima.x + ultima.ancho : 0;
}

/** La posición del texto que hay en una columna, o el final si se pasa. */
export function posicionEn(texto: string, x: number) {
    return celdasDe(texto).find((celda) => celda.x + celda.ancho > x)?.desde ?? texto.length;
}
