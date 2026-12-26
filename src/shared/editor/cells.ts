import { visibleWidth } from "@earendil-works/pi-tui";

const segmenter = new Intl.Segmenter();
const TAB_CHAR = 4;

// Un carácter de los que ve el usuario, con lo que ocupa en la terminal.
export interface Cell {
    // Posiciones en el texto de la línea.
    from: number;
    upTo: number;
    // Columna en la que empieza y cuántas ocupa.
    x: number;
    width: number;
    text: string;
}

/**
 * Cambia los caracteres de control por su dibujo (␛) y los que falsean el orden del
 * texto por �, para que no hagan nada en la terminal. No cambia la longitud, así
 * que las posiciones siguen valiendo. Deja los tabuladores.
 */
export function showable(text: string) {
    return text.replace(/[\p{Cc}\p{Bidi_Control}]/gu, (c) => {
        const code = c.charCodeAt(0);
        if (c === "\t") return c;
        if (code < 0x20) return String.fromCharCode(0x2400 + code);
        return code === 0x7f ? "␡" : "�";
    });
}

export function cellsOf(text: string): Cell[] {
    let x = 0;
    return Array.from(segmenter.segment(showable(text)), ({ segment, index }) => {
        const width = segment === "\t" ? TAB_CHAR - (x % TAB_CHAR) : visibleWidth(segment);
        const cell = {
            from: index,
            upTo: index + segment.length,
            x,
            width,
            text: segment === "\t" ? " ".repeat(width) : segment,
        };
        x += width;
        return cell;
    });
}

/** La columna de la terminal en la que cae una posición del texto. */
export function columnOf(text: string, position: number) {
    const cells = cellsOf(text);
    const cell = cells.find(({ upTo }) => upTo > position);
    const lastOne = cells.at(-1);
    return cell ? cell.x : lastOne ? lastOne.x + lastOne.width : 0;
}

/** La posición del texto que hay en una columna, o el final si se pasa. */
export function positionAt(text: string, x: number) {
    return cellsOf(text).find((cell) => cell.x + cell.width > x)?.from ?? text.length;
}
