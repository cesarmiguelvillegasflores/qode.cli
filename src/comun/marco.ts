import { marcar } from "./transparencia.ts";
import type { Celda } from "./transparencia.ts";

// Por debajo de este ancho, los lados quitarían demasiado sitio al contenido.
const ANCHO_MINIMO = 12;

// Columnas que ocupa el marco a cada lado.
export function ladoDelMarco(ancho: number) {
    return ancho < ANCHO_MINIMO ? 0 : 1;
}

// Las rayas del borde: finas y pegadas al panel, en el lado de cada celda que
// da al interior. Una raya de dibujo de cajas (│ ─ ╭) va por el medio de su
// celda, y una celda no puede ser mitad del color de fuera y mitad del panel:
// sobre la conversación con fondo de color quedaba un anillo oscuro.
export const RAYA_ARRIBA = "▁";
export const RAYA_ABAJO = "▔";
export const RAYA_IZQUIERDA = "▕";
export const RAYA_DERECHA = "▏";

// Cómo se componen las líneas de un bloque enmarcado de `alto` filas y
// `ancho` columnas: las esquinas dejan ver lo de debajo, las rayas van sobre
// su fondo y el interior es opaco.
export function celdasDelMarco(alto: number, ancho: number): Celda[][] {
    return Array.from({ length: alto }, (_, fila) =>
        Array.from({ length: ancho }, (_, col): Celda => {
            const extremoFila = fila === 0 || fila === alto - 1;
            const extremoCol = col === 0 || col === ancho - 1;
            if (extremoFila && extremoCol) {
                return "fuera";
            }
            return extremoFila || extremoCol ? "borde" : "opaca";
        }),
    );
}

// La colita de un globo: sale del borde de arriba o del de abajo, en esa columna.
export interface Colita {
    lado: "arriba" | "abajo";
    col: number;
}

// Las rayas de arriba y de abajo de un bloque de `ancho` columnas.
export function rayasDelMarco(ancho: number, borde: (texto: string) => string, colita?: Colita) {
    const raya = (lado: Colita["lado"], trazo: string, punta: string) => {
        if (colita?.lado !== lado) {
            return ` ${borde(trazo.repeat(ancho - 2))} `;
        }
        const antes = Math.max(0, Math.min(colita.col - 1, ancho - 3));
        return ` ${borde(trazo.repeat(antes) + punta + trazo.repeat(ancho - 3 - antes))} `;
    };
    return { arriba: raya("arriba", RAYA_ARRIBA, "▲"), abajo: raya("abajo", RAYA_ABAJO, "▼") };
}

// Rodea las líneas con un borde fino pegado a ellas. Cada una debe medir
// `ancho - 2 * ladoDelMarco(ancho)`. Siempre añade una fila arriba y otra
// abajo, vacías si no hay sitio para el borde. Las marca para que, fuera de
// las rayas, se vea lo que hay debajo (src/comun/transparencia.ts). Con
// `colita`, el borde apunta con ella a quien habla.
export function enmarcar(
    lineas: readonly string[],
    ancho: number,
    borde: (texto: string) => string,
    colita?: Colita,
) {
    if (ladoDelMarco(ancho) === 0) {
        const vacia = " ".repeat(ancho);
        return [vacia, ...lineas, vacia];
    }
    const { arriba, abajo } = rayasDelMarco(ancho, borde, colita);
    const enmarcadas = [
        arriba,
        ...lineas.map((linea) => borde(RAYA_IZQUIERDA) + linea + borde(RAYA_DERECHA)),
        abajo,
    ];
    marcar(enmarcadas, celdasDelMarco(enmarcadas.length, ancho));
    return enmarcadas;
}
