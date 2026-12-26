import type { Zone } from "../zones.ts";

// Pi has no transparent overlays: the frame is thin pieces (horizontal lines and one-character
// columns), each in its own overlay.
export interface Piece {
    row: number;
    col: number;
    // All of the same width.
    lines: string[];
}

function horizontal(row: number, col: number, left: string, width: number, right: string): Piece {
    return { row, col, lines: [left + "─".repeat(width) + right] };
}

function vertical(row: number, col: number, lines: string[]): Piece {
    return { row, col, lines };
}

// Leaves of each piece only what falls inside the screen.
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

// A zone's rounded border. "outside" puts it around; on row 0 (the bar) there is no room above
// and it stays as an open pocket. "inside" puts it on its outline, with only the corners and
// the sides, so as not to cover the zone's own borders.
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
