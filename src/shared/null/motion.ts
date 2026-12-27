import { PET_WIDTH, PET } from "../pet.ts";
import type { Stroke } from "../dots.ts";
import type { Zone } from "../zones.ts";
import { FULL_SIZE, MINI_SIZE, drawSize } from "./size.ts";

export interface Point {
    row: number;
    col: number;
}

// Where null's block is and what size the mascot has (size.ts).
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

// The mascot floats a row up and down: its overlay has one row more than the drawing, empty
// above or below depending on the moment.
export const MASCOT_HEIGHT = PET.length + 1;

// Columns between the mascot and the balloon (whose first column is the tail).
const SEPARATION = 1;

export const TRAVEL_DURATION = 450;
// If it also changes size, it takes longer, so one sees how it shrinks or grows.
export const CHANGE_DURATION = 750;
export const FLOAT_PERIOD = 1600;

// The block is the mascot on the left and the balloon on the right, one row lower so the tail
// is at the height of the eyes.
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

// Where the block goes. If it perches, the mascot ends up right over the zone (the start
// screen's drawing). If there is no zone, in the center. Otherwise, below the zone and its
// frame if it fits (or always, with `onlyBelow`), otherwise above, and failing that, where
// there is more room; horizontally, centered with the zone. Always inside the screen.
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
        // The overlay's first row is the one left free when floating.
        return inside({ row: zone.row - 1, col: zone.col });
    }

    // What the frame takes outside the zone. With `onlyBelow` the zone is only an anchor,
    // without a frame.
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

// null right over a drawing of itself and at its size, or as close as fits.
export function poseAt(zone: Zone, screen: Screen): Pose {
    // The zone of the miniature next to the chat, which always fits.
    if (zone.id === "null") {
        return { row: zone.row - 1, col: zone.col, size: MINI_SIZE };
    }
    const dot = locate(zone, true, { width: PET_WIDTH, height: MASCOT_HEIGHT }, screen);
    return { ...dot, size: FULL_SIZE };
}

// What the whole of null takes in a pose, with the row it leaves free when floating.
export function poseZone({ row, col }: Point): Zone {
    return { id: "null", row, col, width: PET_WIDTH, height: MASCOT_HEIGHT };
}

export function durationOf(from: Pose, upTo: Pose) {
    return from.size === upTo.size ? TRAVEL_DURATION : CHANGE_DURATION;
}

// The pose `ms` milliseconds after leaving. When changing size it starts and stops slowly, and
// advances by fractions of a cell.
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

// null in a pose: the lines of its overlay and where it goes. Whole it is the usual drawing; in
// the other sizes it is placed to the nearest dot, not cell.
export function drawPose(pose: Pose, lift: 0 | 1, stroke: Stroke): { dot: Point; lines: string[] } {
    if (pose.size === FULL_SIZE && Number.isInteger(pose.row) && Number.isInteger(pose.col)) {
        return { dot: { row: pose.row, col: pose.col }, lines: mascotLines(lift) };
    }
    const x = Math.max(0, Math.round(pose.col * 2));
    // The first row is the one left free when floating.
    const y = Math.max(0, Math.round((pose.row + 1 - lift) * 4));
    return {
        dot: { row: Math.floor(y / 4), col: Math.floor(x / 2) },
        lines: drawSize(Math.round(pose.size), stroke, x % 2, y % 4),
    };
}

// A trip from one point to another that slows on arrival. `progress` goes from 0 to 1.
export function interpolate(from: Point, upTo: Point, progressState: number): Point {
    const p = Math.max(0, Math.min(1, progressState));
    const soft = 1 - (1 - p) ** 3;
    return {
        row: Math.round(from.row + (upTo.row - from.row) * soft),
        col: Math.round(from.col + (upTo.col - from.col) * soft),
    };
}

// How much the mascot rises when floating (0 or 1 row) at `ms` milliseconds.
export function floating(ms: number): 0 | 1 {
    return ms % FLOAT_PERIOD < FLOAT_PERIOD / 2 ? 0 : 1;
}

// The lines of the mascot's overlay: the drawing, intact, with the free row below when it rises
// and above when it falls, and the gap to the balloon on the right, so the block always
// measures the same. Being composed with transparency (transparency.ts), those gaps let what is
// below show.
export function mascotLines(lift: 0 | 1): string[] {
    const filler = " ".repeat(SEPARATION);
    const blank = " ".repeat(PET_WIDTH);
    return (lift ? [...PET, blank] : [blank, ...PET]).map((line) => line + filler);
}
