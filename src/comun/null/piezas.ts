import type { Zona } from "../zonas.ts";

// Pi no tiene overlays transparentes: el marco son piezas finas (líneas
// horizontales y columnas de un carácter), cada una en su overlay.
export interface Pieza {
    fila: number;
    col: number;
    // Todas del mismo ancho.
    lineas: string[];
}

function horizontal(fila: number, col: number, izquierda: string, ancho: number, derecha: string): Pieza {
    return { fila, col, lineas: [izquierda + "─".repeat(ancho) + derecha] };
}

function vertical(fila: number, col: number, lineas: string[]): Pieza {
    return { fila, col, lineas };
}

// Deja de cada pieza solo lo que cae dentro de la pantalla.
function recortar(pieza: Pieza, filas: number, columnas: number): Pieza | undefined {
    const ancho = Array.from(pieza.lineas[0] ?? "").length;
    const saltarFilas = Math.max(0, -pieza.fila);
    const saltarCols = Math.max(0, -pieza.col);
    const lineas = pieza.lineas
        .slice(saltarFilas, Math.max(0, filas - pieza.fila))
        .map((linea) =>
            Array.from(linea)
                .slice(saltarCols, Math.max(0, columnas - pieza.col))
                .join(""),
        );
    if (lineas.length === 0 || saltarCols >= ancho || lineas[0] === "") {
        return undefined;
    }
    return { fila: pieza.fila + saltarFilas, col: pieza.col + saltarCols, lineas };
}

// El borde redondeado de una zona. «fuera» lo pone alrededor; en la fila 0
// (la barra) no hay sitio arriba y queda como un bolsillo abierto. «dentro»
// lo pone sobre su contorno, con solo las esquinas y los lados, para no
// tapar los bordes propios de la zona.
export function marco(zona: Zona, filas: number, columnas: number): Pieza[] {
    const { fila, col, ancho, alto } = zona;
    let piezas: Pieza[];
    if (zona.borde === "flechas") {
        piezas = [
            vertical(fila, col - 1, Array<string>(alto).fill("▶")),
            vertical(fila, col + ancho, Array<string>(alto).fill("◀")),
        ];
    } else if (zona.borde === "dentro") {
        const lado = (arriba: string, abajo: string) => [
            arriba,
            ...Array<string>(Math.max(0, alto - 2)).fill("│"),
            ...(alto > 1 ? [abajo] : []),
        ];
        piezas = [
            vertical(fila, col, lado("╭", "╰")),
            vertical(fila, col + ancho - 1, lado("╮", "╯")),
        ];
    } else {
        const lados = Array<string>(alto).fill("│");
        piezas = [
            horizontal(fila - 1, col - 1, "╭", ancho, "╮"),
            vertical(fila, col - 1, lados),
            vertical(fila, col + ancho, lados),
            horizontal(fila + alto, col - 1, "╰", ancho, "╯"),
        ];
    }
    return piezas.flatMap((pieza) => recortar(pieza, filas, columnas) ?? []);
}
