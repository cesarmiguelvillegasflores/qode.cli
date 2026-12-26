import { mark } from "./transparency.ts";
import type { Cell } from "./transparency.ts";

// Por debajo de este ancho, los lados quitarían demasiado sitio al contenido.
const MIN_WIDTH = 12;

// Columnas que ocupa el marco a cada lado.
export function frameSide(width: number) {
    return width < MIN_WIDTH ? 0 : 1;
}

// Las rayas del borde: finas y pegadas al panel, en el lado de cada celda que
// da al interior. Una raya de dibujo de cajas (│ ─ ╭) va por el medio de su
// celda, y una celda no puede ser mitad del color de fuera y mitad del panel:
// sobre la conversación con fondo de color quedaba un anillo oscuro.
export const RULE_UP = "▁";
export const RULE_DOWN = "▔";
export const RULE_LEFT = "▕";
export const RULE_RIGHT = "▏";

// Cómo se componen las líneas de un bloque enmarcado de `alto` filas y
// `ancho` columnas: las esquinas dejan ver lo de debajo, las rayas van sobre
// su fondo y el interior es opaco.
export function frameCells(height: number, width: number): Cell[][] {
    return Array.from({ length: height }, (_, row) =>
        Array.from({ length: width }, (_, col): Cell => {
            const endRow = row === 0 || row === height - 1;
            const endCol = col === 0 || col === width - 1;
            if (endRow && endCol) {
                return "outside";
            }
            return endRow || endCol ? "border" : "opaque";
        }),
    );
}

// La colita de un globo: sale del borde de arriba o del de abajo, en esa columna.
export interface Tail {
    side: "up" | "down";
    col: number;
}

// Las rayas de arriba y de abajo de un bloque de `ancho` columnas.
export function frameRules(width: number, border: (text: string) => string, tail?: Tail) {
    const rule = (side: Tail["side"], stroke: string, tip: string) => {
        if (tail?.side !== side) {
            return ` ${border(stroke.repeat(width - 2))} `;
        }
        const before = Math.max(0, Math.min(tail.col - 1, width - 3));
        return ` ${border(stroke.repeat(before) + tip + stroke.repeat(width - 3 - before))} `;
    };
    return { up: rule("up", RULE_UP, "▲"), down: rule("down", RULE_DOWN, "▼") };
}

// Rodea las líneas con un borde fino pegado a ellas. Cada una debe medir
// `ancho - 2 * ladoDelMarco(ancho)`. Siempre añade una fila arriba y otra
// abajo, vacías si no hay sitio para el borde. Las marca para que, fuera de
// las rayas, se vea lo que hay debajo (src/comun/transparencia.ts). Con
// `colita`, el borde apunta con ella a quien habla.
export function frameLines(
    lines: readonly string[],
    width: number,
    border: (text: string) => string,
    tail?: Tail,
) {
    if (frameSide(width) === 0) {
        const blank = " ".repeat(width);
        return [blank, ...lines, blank];
    }
    const { up, down } = frameRules(width, border, tail);
    const framed = [
        up,
        ...lines.map((line) => border(RULE_LEFT) + line + border(RULE_RIGHT)),
        down,
    ];
    mark(framed, frameCells(framed.length, width));
    return framed;
}
