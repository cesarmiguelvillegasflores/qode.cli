import { MINI_WIDTH, PET_WIDTH, SPRITE } from "../pet.ts";
import { braille, drawDots, octant } from "../dots.ts";
import type { Stroke } from "../dots.ts";

// null at any size between whole and miniature, always computed from the original sprite and
// with its proportions. The sizes are its width in dots (two per column): the whole one has one
// dot per pixel of the sprite.
export const FULL_SIZE = PET_WIDTH * 2;
export const MINI_SIZE = MINI_WIDTH * 2;

// A dot is filled if the sprite covers at least this part of it. With less than half, the thin
// strokes of the eyes are kept at every size.
const COVERAGE = 0.4;

const silhouettes = new Map<number, boolean[][]>();

// The filled dots of null at that width.
export function silhouette(width: number): boolean[][] {
    let dots = silhouettes.get(width);
    if (!dots) {
        dots = reduce(SPRITE, width);
        silhouettes.set(width, dots);
    }
    return dots;
}

// The filled dots of a sprite at that width.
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

// How much of a rectangle of the sprite is drawn, from 0 to 1.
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

// null at that width, shifted within the first cell: up to 1 dot to the right and up to 3 down.
export function drawSize(width: number, stroke: Stroke, right = 0, down = 0): string[] {
    return drawDots(silhouette(width), stroke, right, down);
}

// Which characters to draw dots with: octants, which are solid, on terminals that draw them
// themselves without depending on the font; otherwise, the same dots in braille. There is no
// way to ask: they are recognized by their environment, which multiplexers inherit too.
export function strokeOf(environment: NodeJS.ProcessEnv): Stroke {
    const withOctants =
        environment["KITTY_WINDOW_ID"] !== undefined ||
        environment["KITTY_PID"] !== undefined ||
        environment["GHOSTTY_RESOURCES_DIR"] !== undefined ||
        /^(xterm-kitty|xterm-ghostty|foot)/.test(environment["TERM"] ?? "");
    return withOctants ? octant : braille;
}

// null in miniature, next to the chat.
export function miniDrawing(environment: NodeJS.ProcessEnv): readonly string[] {
    return drawSize(MINI_SIZE, strokeOf(environment));
}
