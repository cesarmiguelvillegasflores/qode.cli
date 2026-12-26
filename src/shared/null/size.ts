import { MINI_WIDTH, PET_WIDTH, SPRITE } from "../pet.ts";
import { braille, drawDots, octant } from "../dots.ts";
import type { Stroke } from "../dots.ts";

// null a cualquier tamaño entre el entero y la miniatura, calculado siempre
// del sprite original y con sus proporciones. Los tamaños son su ancho en
// puntos (dos por columna): el entero tiene un punto por píxel del sprite.
export const FULL_SIZE = PET_WIDTH * 2;
export const MINI_SIZE = MINI_WIDTH * 2;

// Un punto se llena si el sprite cubre al menos esta parte de él. Con menos de
// la mitad, los trazos finos de los ojos se conservan en todos los tamaños.
const COVERAGE = 0.4;

const silhouettes = new Map<number, boolean[][]>();

// Los puntos llenos de null con ese ancho.
export function silhouette(width: number): boolean[][] {
    let dots = silhouettes.get(width);
    if (!dots) {
        dots = reduce(SPRITE, width);
        silhouettes.set(width, dots);
    }
    return dots;
}

// Los puntos llenos de un sprite con ese ancho.
export function reduce(sprite: readonly string[], width: number): boolean[][] {
    const scale = sprite[0]!.length / width;
    const height = Math.round(sprite.length / scale);
    const heightScale = sprite.length / height;
    return Array.from({ length: height }, (_, y) =>
        Array.from(
            { length: width },
            (_, x) => covered(sprite, x * scale, y * heightScale, scale, heightScale) >= COVERAGE,
        ),
    );
}

// Qué parte de un rectángulo del sprite está dibujada, de 0 a 1.
function covered(sprite: readonly string[], x: number, y: number, width: number, height: number) {
    const common = (from: number, long: number, pixel: number) =>
        Math.max(0, Math.min(from + long, pixel + 1) - Math.max(from, pixel));
    let area = 0;
    for (let row = Math.floor(y); row < y + height; row++) {
        for (let col = Math.floor(x); col < x + width; col++) {
            if (sprite[row]?.[col] === "#") {
                area += common(y, height, row) * common(x, width, col);
            }
        }
    }
    return area / (width * height);
}

// null con ese ancho, corrido dentro de la primera celda: hasta 1 punto a la
// derecha y hasta 3 abajo.
export function drawSize(width: number, stroke: Stroke, right = 0, down = 0): string[] {
    return drawDots(silhouette(width), stroke, right, down);
}

// Con qué caracteres dibujar puntos: octantes, que son macizos, en las terminales
// que los dibujan ellas mismas sin depender de la fuente; si no, los mismos
// puntos en braille. No hay forma de preguntarlo: se reconocen por su entorno,
// que también heredan los multiplexores.
export function strokeOf(environment: NodeJS.ProcessEnv): Stroke {
    const withOctants =
        environment["KITTY_WINDOW_ID"] !== undefined ||
        environment["KITTY_PID"] !== undefined ||
        environment["GHOSTTY_RESOURCES_DIR"] !== undefined ||
        /^(xterm-kitty|xterm-ghostty|foot)/.test(environment["TERM"] ?? "");
    return withOctants ? octant : braille;
}

// null en miniatura, junto al chat.
export function miniDrawing(environment: NodeJS.ProcessEnv): readonly string[] {
    return drawSize(MINI_SIZE, strokeOf(environment));
}
