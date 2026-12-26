import { drawDots } from "../dots.ts";
import type { Stroke } from "../dots.ts";
import type { Screen, Point } from "./motion.ts";
import { FULL_SIZE, silhouette } from "./size.ts";

// Lo que tarda null en formarse, y en deshacerse, que es lo mismo al revés.
export const APPEARANCE_DURATION = 1300;
// Lo que tarda cada punto en llegar a su sitio.
const FLIGHT = 550;
// Desde cuánto más lejos llega cada uno, en puntos, y lo que gira por el camino.
const FAR = 9;
const ROTATION = Math.PI * 1.2;
// Las vueltas de la espiral en la que van saliendo.
const LAPS = 2.5;
// Celdas alrededor de null por las que pasan los puntos.
const MARGIN_COLS = 6;
const MARGIN_ROWS = 3;

interface Particle {
    // Su sitio en la silueta.
    x: number;
    y: number;
    // El mismo desde el centro.
    radius: number;
    angle: number;
    departs: number;
}

let particles: Particle[] | undefined;

// Los puntos del dibujo original, en el orden de una espiral de fuera hacia dentro.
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

/** De 0 a 1: null empieza tenue, como un fantasma. */
export function sharpness(ms: number) {
    return Math.max(0, Math.min(1, ms / APPEARANCE_DURATION));
}

/**
 * null formándose en espiral, a los `ms` milisegundos: las líneas de su overlay y
 * dónde van, sin salirse de la pantalla. `pose` es donde queda al terminar, con todos
 * sus puntos en su sitio.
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
    // La primera fila de la pose es la que queda libre al flotar.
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
