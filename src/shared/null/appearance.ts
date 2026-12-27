import { drawDots } from "../dots.ts";
import type { Stroke } from "../dots.ts";
import type { Screen, Point } from "./motion.ts";
import { FULL_SIZE, silhouette } from "./size.ts";

// How long null takes to form, and to come apart, which is the same in reverse.
export const APPEARANCE_DURATION = 1300;
// How long each dot takes to reach its place.
const FLIGHT = 550;
// From how much farther each one arrives, in dots, and how much it turns on the way.
const FAR = 9;
const ROTATION = Math.PI * 1.2;
// The turns of the spiral in which they come out.
const LAPS = 2.5;
// Cells around null the dots pass through.
const MARGIN_COLS = 6;
const MARGIN_ROWS = 3;

interface Particle {
    // Its place in the silhouette.
    x: number;
    y: number;
    // The same from the center.
    radius: number;
    angle: number;
    departs: number;
}

let particles: Particle[] | undefined;

// The dots of the original drawing, in the order of a spiral from the outside in.
function prepare(): Particle[] {
    const dots = silhouette(FULL_SIZE);
    const cx = FULL_SIZE / 2;
    const cy = dots.length / 2;
    const far = Math.hypot(cx, cy);
    const noCommand = dots.flatMap((row, y) =>
        row.flatMap((filled, x) => {
            if (!filled) {
                return [];
            }
            const radius = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
            const angle = Math.atan2(y + 0.5 - cy, x + 0.5 - cx);
            const lap = angle / (2 * Math.PI) + 0.5;
            return [{ x, y, radius, angle, turn: Math.floor((1 - radius / far) * LAPS) + lap }];
        }),
    );
    const latest = Math.max(...noCommand.map(({ turn }) => turn));
    return noCommand.map(({ turn, ...rest }) => ({
        ...rest,
        departs: (turn / latest) * (APPEARANCE_DURATION - FLIGHT),
    }));
}

/** From 0 to 1: null starts faint, like a ghost. */
export function sharpness(ms: number) {
    return Math.max(0, Math.min(1, ms / APPEARANCE_DURATION));
}

/**
 * null forming in a spiral, at `ms` milliseconds: the lines of its overlay and where they go,
 * without leaving the screen. `pose` is where it ends up, with all its dots in place.
 */
export function drawAppearance(
    pose: Point,
    ms: number,
    stroke: Stroke,
    screen: Screen,
): { dot: Point; lines: string[] } {
    particles ??= prepare();
    const height = silhouette(FULL_SIZE).length;
    const cx = FULL_SIZE / 2;
    const cy = height / 2;
    const cols = Math.min(MARGIN_COLS, pose.col);
    // The pose's first row is the one left free when floating.
    const rows = Math.min(MARGIN_ROWS, pose.row + 1);
    const dot = { row: pose.row + 1 - rows, col: pose.col - cols };
    const totalHeight = Math.min(rows + MARGIN_ROWS + Math.ceil(height / 4), screen.rows - dot.row);
    const totalWidth = Math.min(cols + MARGIN_COLS + FULL_SIZE / 2, screen.columnCount - dot.col);
    const canvas = Array.from({ length: Math.max(0, totalHeight) * 4 }, () =>
        Array<boolean>(Math.max(0, totalWidth) * 2).fill(false),
    );
    for (const { x, y, radius, angle, departs } of particles) {
        const p = (ms - departs) / FLIGHT;
        if (p <= 0) {
            continue;
        }
        const missing = (1 - Math.min(1, p)) ** 2;
        const far = radius + missing * FAR;
        const turnAngle = angle - missing * ROTATION;
        const px = missing === 0 ? x : Math.floor(cx + Math.cos(turnAngle) * far);
        const py = missing === 0 ? y : Math.floor(cy + Math.sin(turnAngle) * far);
        const row = canvas[py + rows * 4];
        if (row?.[px + cols * 2] !== undefined) {
            row[px + cols * 2] = true;
        }
    }
    return { dot, lines: drawDots(canvas, stroke) };
}
