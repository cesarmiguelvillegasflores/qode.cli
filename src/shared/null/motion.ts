import { PET_WIDTH, PET } from "../pet.ts";
import type { Stroke } from "../dots.ts";
import type { Zone } from "../zones.ts";
import { FULL_SIZE, MINI_SIZE, drawSize } from "./size.ts";

export interface Point {
    row: number;
    col: number;
}

// Dónde está el bloque de null y qué tamaño tiene la mascota (tamano.ts).
export interface Pose extends Point {
    size: number;
}

export interface Measure {
    width: number;
    height: number;
}

export interface Screen {
    rows: number;
    columnCount: number;
}

// La mascota flota una fila arriba y abajo: su overlay tiene una fila más que
// el dibujo, vacía arriba o abajo según el momento.
export const MASCOT_HEIGHT = PET.length + 1;

// Columnas entre la mascota y el globo (cuya primera columna es la colita).
const SEPARATION = 1;

export const TRAVEL_DURATION = 450;
// Si además cambia de tamaño, tarda más, para que se vea cómo encoge o crece.
export const CHANGE_DURATION = 750;
export const FLOAT_PERIOD = 1600;

// El bloque es la mascota a la izquierda y el globo a la derecha, una fila
// más abajo para que la colita quede a la altura de los ojos.
export function blockMeasure(balloon: Measure): Measure {
    return {
        width: PET_WIDTH + SEPARATION + balloon.width,
        height: Math.max(MASCOT_HEIGHT, balloon.height + 1),
    };
}

export function balloonPosition(block: Point): Point {
    return { row: block.row + 1, col: block.col + PET_WIDTH + SEPARATION };
}

function limitTo(value: number, minimum: number, maximum: number) {
    return Math.max(minimum, Math.min(value, Math.max(minimum, maximum)));
}

// Dónde va el bloque. Si se posa, la mascota queda justo sobre la zona (el
// dibujo del inicio). Si no hay zona, en el centro. Si no, debajo de la zona y
// su marco si cabe (o siempre, con `soloDebajo`), si no encima, y si tampoco,
// donde haya más sitio; en horizontal, centrado con la zona. Siempre dentro de
// la pantalla.
export function locate(
    zone: Zone | undefined,
    poseIt: boolean,
    block: Measure,
    screen: Screen,
    onlyBelow = false,
): Point {
    const inside = (dot: Point): Point => ({
        row: limitTo(dot.row, 0, screen.rows - block.height),
        col: limitTo(dot.col, 0, screen.columnCount - block.width),
    });
    if (!zone) {
        return inside({
            row: Math.floor((screen.rows - block.height) / 2),
            col: Math.floor((screen.columnCount - block.width) / 2),
        });
    }
    if (poseIt) {
        // La primera fila del overlay es la que queda libre al flotar.
        return inside({ row: zone.row - 1, col: zone.col });
    }

    // Lo que ocupa el marco fuera de la zona. Con `soloDebajo` la zona es
    // solo un ancla, sin marco.
    const margin = zone.border === "inside" || onlyBelow ? 0 : 1;
    const col = Math.round(zone.col + zone.width / 2 - block.width / 2);
    const down = zone.row + zone.height + margin;
    const up = zone.row - margin - block.height;
    if (onlyBelow || down + block.height <= screen.rows) {
        return inside({ row: down, col });
    }
    if (up >= 0) {
        return inside({ row: up, col });
    }
    const spotBelow = screen.rows - down;
    const spotAbove = zone.row - margin;
    return inside({ row: spotBelow >= spotAbove ? down : up, col });
}

// null justo sobre un dibujo suyo y con su tamaño, o lo más cerca que quepa.
export function poseAt(zone: Zone, screen: Screen): Pose {
    // La zona de la miniatura junto al chat, que siempre cabe.
    if (zone.id === "null") {
        return { row: zone.row - 1, col: zone.col, size: MINI_SIZE };
    }
    const dot = locate(zone, true, { width: PET_WIDTH, height: MASCOT_HEIGHT }, screen);
    return { ...dot, size: FULL_SIZE };
}

// Lo que ocupa null entero en una pose, con la fila que deja libre al flotar.
export function poseZone({ row, col }: Point): Zone {
    return { id: "null", row, col, width: PET_WIDTH, height: MASCOT_HEIGHT };
}

export function durationOf(from: Pose, upTo: Pose) {
    return from.size === upTo.size ? TRAVEL_DURATION : CHANGE_DURATION;
}

// La pose a los `ms` milisegundos de salir. Al cambiar de tamaño arranca y
// frena despacio, y avanza por fracciones de celda.
export function onTheWay(from: Pose, upTo: Pose, ms: number): Pose {
    const p = Math.max(0, Math.min(1, ms / durationOf(from, upTo)));
    if (from.size === upTo.size) {
        return { ...interpolate(from, upTo, p), size: upTo.size };
    }
    const soft = p * p * (3 - 2 * p);
    const between = (a: number, b: number) => a + (b - a) * soft;
    return {
        row: between(from.row, upTo.row),
        col: between(from.col, upTo.col),
        size: between(from.size, upTo.size),
    };
}

// null en una pose: las líneas de su overlay y dónde va. Entero es el dibujo de
// siempre; en los demás tamaños se coloca al punto más cercano, no a la celda.
export function drawPose(pose: Pose, lift: 0 | 1, stroke: Stroke): { dot: Point; lines: string[] } {
    if (pose.size === FULL_SIZE && Number.isInteger(pose.row) && Number.isInteger(pose.col)) {
        return { dot: { row: pose.row, col: pose.col }, lines: mascotLines(lift) };
    }
    const x = Math.max(0, Math.round(pose.col * 2));
    // La primera fila es la que queda libre al flotar.
    const y = Math.max(0, Math.round((pose.row + 1 - lift) * 4));
    return {
        dot: { row: Math.floor(y / 4), col: Math.floor(x / 2) },
        lines: drawSize(Math.round(pose.size), stroke, x % 2, y % 4),
    };
}

// Viaje de un punto a otro que frena al llegar. `progreso` va de 0 a 1.
export function interpolate(from: Point, upTo: Point, progressState: number): Point {
    const p = Math.max(0, Math.min(1, progressState));
    const soft = 1 - (1 - p) ** 3;
    return {
        row: Math.round(from.row + (upTo.row - from.row) * soft),
        col: Math.round(from.col + (upTo.col - from.col) * soft),
    };
}

// Cuánto sube la mascota al flotar (0 o 1 fila) a los `ms` milisegundos.
export function floating(ms: number): 0 | 1 {
    return ms % FLOAT_PERIOD < FLOAT_PERIOD / 2 ? 0 : 1;
}

// Las líneas del overlay de la mascota: el dibujo, intacto, con la fila libre
// abajo cuando sube y arriba cuando baja, y la separación con el globo a la
// derecha, para que el bloque mida siempre lo mismo. Al componerse con
// transparencia (transparencia.ts), esos huecos dejan ver lo de debajo.
export function mascotLines(lift: 0 | 1): string[] {
    const filler = " ".repeat(SEPARATION);
    const blank = " ".repeat(PET_WIDTH);
    return (lift ? [...PET, blank] : [blank, ...PET]).map((line) => line + filler);
}
