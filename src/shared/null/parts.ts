import type { Zone } from "../zones.ts";

// Pi no tiene overlays transparentes: el marco son piezas finas (líneas
// horizontales y columnas de un carácter), cada una en su overlay.
export interface Piece {
    row: number;
    col: number;
    // Todas del mismo ancho.
    lines: string[];
}

function horizontal(row: number, col: number, left: string, width: number, right: string): Piece {
    return { row, col, lines: [left + "─".repeat(width) + right] };
}

function vertical(row: number, col: number, lines: string[]): Piece {
    return { row, col, lines };
}

// Deja de cada pieza solo lo que cae dentro de la pantalla.
function trim(piece: Piece, rows: number, columnCount: number): Piece | undefined {
    const width = Array.from(piece.lines[0] ?? "").length;
    const skipRows = Math.max(0, -piece.row);
    const skipCols = Math.max(0, -piece.col);
    const lines = piece.lines
        .slice(skipRows, Math.max(0, rows - piece.row))
        .map((line) =>
            Array.from(line)
                .slice(skipCols, Math.max(0, columnCount - piece.col))
                .join(""),
        );
    if (lines.length === 0 || skipCols >= width || lines[0] === "") {
        return undefined;
    }
    return { row: piece.row + skipRows, col: piece.col + skipCols, lines };
}

// El borde redondeado de una zona. «fuera» lo pone alrededor; en la fila 0
// (la barra) no hay sitio arriba y queda como un bolsillo abierto. «dentro»
// lo pone sobre su contorno, con solo las esquinas y los lados, para no
// tapar los bordes propios de la zona.
export function frame(zone: Zone, rows: number, columnCount: number): Piece[] {
    const { row, col, width, height } = zone;
    let pieces: Piece[];
    if (zone.border === "arrows") {
        pieces = [
            vertical(row, col - 1, Array<string>(height).fill("▶")),
            vertical(row, col + width, Array<string>(height).fill("◀")),
        ];
    } else if (zone.border === "inside") {
        const side = (up: string, down: string) => [
            up,
            ...Array<string>(Math.max(0, height - 2)).fill("│"),
            ...(height > 1 ? [down] : []),
        ];
        pieces = [
            vertical(row, col, side("╭", "╰")),
            vertical(row, col + width - 1, side("╮", "╯")),
        ];
    } else {
        const sides = Array<string>(height).fill("│");
        pieces = [
            horizontal(row - 1, col - 1, "╭", width, "╮"),
            vertical(row, col - 1, sides),
            vertical(row, col + width, sides),
            horizontal(row + height, col - 1, "╰", width, "╯"),
        ];
    }
    return pieces.flatMap((piece) => trim(piece, rows, columnCount) ?? []);
}
