import type { Panel } from "./paneles.ts";

// Los iconos de los paneles contraídos, con un punto por píxel. Son los dibujos
// del usuario (de 16 × 15 y 14 × 17 píxeles) algo más pequeños, rehechos a mano:
// reducidos sin más perderían los trazos, que son de un píxel.
export const ICONOS: Record<Panel, readonly string[]> = {
    estado: [
        ".##########.",
        "#..........#",
        "#....#.....#",
        "#...##.....#",
        "#.###.#.##.#",
        "#.....#.#..#",
        "#......#...#",
        "#..........#",
        ".##########.",
        "....####....",
        "..########..",
    ],
    todos: [
        "...######...",
        "############",
        "#..........#",
        "#....#.....#",
        "#.#.#..###.#",
        "#..#.......#",
        "#....#.....#",
        "#.#.#..###.#",
        "#..#.......#",
        "#..........#",
        "#.###......#",
        "#.#.#..###.#",
        "#.###......#",
        "#..........#",
        "############",
    ],
};
