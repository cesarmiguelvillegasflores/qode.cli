import type { ThemeColor } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { formatCost, formatTime, formatSpeed } from "../../shared/format.ts";
import { LEVEL_COLOR } from "../../shared/model.ts";
import type { Level } from "../../shared/model.ts";
import type { Role } from "../../shared/roles.ts";
import { escapeLine, trim } from "../../shared/text.ts";
import type { Zone } from "../../shared/zones.ts";
import { texts } from "./texts.ts";
import type { Usage, UsageWindow } from "./usage.ts";

// What has been consumed, on the right of the bar.
export interface Consumption {
    // Percentage of the context window, or null if not yet known.
    context: number | null;
    cost: number;
    // Tokens per second of the last reply, or null if there is none yet.
    speed?: number | null;
    usage?: Usage | undefined;
    // The moment with which the time left to each reset is computed.
    now: number;
}

export interface Data {
    folder: string;
    branch?: string | undefined;
    model?: string | undefined;
    // Only on models with reasoning.
    level?: Level | undefined;
    consumption?: Consumption | undefined;
}

type Token =
    | Extract<Role, "logo" | "cost">
    | Extract<ThemeColor, "dim" | "muted" | "text" | "scrollbarTrack" | `thinking${string}`>;
// A number is a point of the bars' gradient, from 0 (empty) to 1 (full).
export type Color = Token | number;
export type Paint = (color: Color, text: string) => string;

type Part = [Color, string];

// The name of each segment in the zones the bar publishes for the welcome.
export type SegmentId =
    | "qode"
    | "folder"
    | "branch"
    | "model"
    | "reasoning"
    | "context"
    | "cost"
    | "speed"
    | "usage";

interface Segment {
    id: SegmentId;
    parts: Part[];
    // A part that can be trimmed from the start: of a path the end matters.
    trimmable?: number;
    // When room is short, the highest numbers are removed first.
    expendable: number;
    // Goes in the right-aligned group.
    right?: boolean;
}

const NAME = "qode.cli";
const MARGIN = " ";
const SEPARATOR = " · ";
const RIGHT_SEPARATOR = " ◇ ";
// Minimum space between what is on the left and on the right.
const GAP = 3;
const MIN_TRIMMED = 12;
const CELLS = 8;
const CELL = "■";

function measureGroup(segments: Segment[], separator: string) {
    const parts = segments.flatMap(({ parts }) => parts);
    return (
        parts.reduce((total, [, text]) => total + visibleWidth(text), 0) +
        Math.max(0, segments.length - 1) * visibleWidth(separator)
    );
}

function groups(segments: Segment[]) {
    return {
        left: segments.filter((s) => !s.right),
        right: segments.filter((s) => s.right),
    };
}

function measureIt(segments: Segment[]) {
    const { left, right } = groups(segments);
    const gap = left.length && right.length ? GAP : 0;
    return measureGroup(left, SEPARATOR) + gap + measureGroup(right, RIGHT_SEPARATOR);
}

export function fullCells(percentage: number) {
    const clamped = Math.min(100, Math.max(0, percentage));
    return Math.round((clamped / 100) * CELLS);
}

const CLAMP = (n: number) => Math.min(1, Math.max(0, n));

// "ctx ■■■■■■■■ 72%": each filled cell has the color of its point of the gradient, and the
// number that of the point it reaches. In compact, without cells.
function meter(name: string, percentage: number, isCompact: boolean): Part[] {
    const parts: Part[] = [["dim", `${name} `]];
    if (!isCompact) {
        const fullOnes = fullCells(percentage);
        for (let i = 0; i < CELLS; i++) {
            parts.push(i < fullOnes ? [(i + 0.5) / CELLS, CELL] : ["scrollbarTrack", CELL]);
        }
        parts.push(["dim", " "]);
    }
    parts.push([CLAMP(percentage / 100), `${Math.round(percentage)}%`]);
    if (percentage >= 90) {
        parts.push([1, "⚠"]);
    }
    return parts;
}

function windowMeter(windowInfo: UsageWindow, now: number, isCompact: boolean): Part[] {
    const parts = meter(windowInfo.name ?? texts().usage, windowInfo.percentage, isCompact);
    if (!isCompact && windowInfo.resetAt !== undefined && windowInfo.resetAt > now) {
        parts.push(["dim", ` ${formatTime(windowInfo.resetAt - now)}`]);
    }
    return parts;
}

function consumptionSegments({ context, cost, speed, usage, now }: Consumption, isCompact: boolean): Segment[] {
    const t = texts();
    const segments: Segment[] = [
        {
            id: "context",
            parts:
                context === null
                    ? [["dim", `${t.context} `], ["muted", "?"]]
                    : meter(t.context, context, isCompact),
            expendable: 1.5,
            right: true,
        },
        { id: "cost", parts: [["cost", formatCost(cost)]], expendable: 2.7, right: true },
    ];
    if (speed !== undefined) {
        // The first thing removed: it is the least needed.
        segments.push({
            id: "speed",
            parts: [[speed === null ? "dim" : "muted", formatSpeed(speed)]],
            expendable: 3.5,
            right: true,
        });
    }
    if (usage && "windows" in usage && usage.windows.length) {
        // All the windows form a single segment: they are removed together.
        const parts = usage.windows.flatMap((windowInfo, i) => [
            ...(i ? [["dim", RIGHT_SEPARATOR] as Part] : []),
            ...windowMeter(windowInfo, now, isCompact),
        ]);
        segments.push({ id: "usage", parts, expendable: 2.5, right: true });
    } else if (usage && "spent" in usage) {
        segments.push({
            id: "usage",
            parts: [["dim", `${t.usage} `], ["cost", formatCost(usage.spent)]],
            expendable: 2.5,
            right: true,
        });
    }
    return segments;
}


function build(data: Data, isCompact: boolean): Segment[] {
    const model: Part[] = data.model
        ? [["text", escapeLine(data.model)]]
        : [["dim", texts().noModel]];

    return [
        { id: "qode", parts: [["logo", NAME]], expendable: 0 },
        {
            id: "folder",
            parts: [["text", escapeLine(data.folder)]],
            trimmable: 0,
            expendable: 2,
        },
        ...(data.branch
            ? [
                  {
                      id: "branch",
                      parts: [["muted", escapeLine(data.branch)]],
                      expendable: 3,
                  } satisfies Segment,
              ]
            : []),
        { id: "model", parts: model, expendable: 1 },
        ...(data.model && data.level
            ? [
                  {
                      id: "reasoning",
                      parts: [[LEVEL_COLOR[data.level], data.level]],
                      expendable: 1.2,
                  } satisfies Segment,
              ]
            : []),
        ...(data.consumption ? consumptionSegments(data.consumption, isCompact) : []),
    ];
}

// Shortens the paths, in the order they appear, not below a minimum.
function shorten(segments: Segment[], available: number) {
    const copyItem = segments.map((s) => ({
        ...s,
        parts: s.parts.map(([color, text]): Part => [color, text]),
    }));
    for (const { parts, trimmable } of copyItem) {
        const excess = measureIt(copyItem) - available;
        const part = trimmable === undefined ? undefined : parts[trimmable];
        if (excess <= 0) {
            break;
        }
        if (part) {
            const current = visibleWidth(part[1]);
            const added = Math.max(MIN_TRIMMED, current - excess);
            part[1] = trim(part[1], Math.min(current, added), "start");
        }
    }
    return copyItem;
}

// The segments that fit in `available` columns, or undefined if not even "qode" fits. First the
// folder is shortened, then the consumption bars are removed and, if that is not enough,
// segments.
function distribute(data: Data, available: number): Segment[] | undefined {
    const fullOnes = shorten(build(data, false), available);
    if (measureIt(fullOnes) <= available) {
        return fullOnes;
    }
    let segments = build(data, true);
    let shortened = shorten(segments, available);
    while (measureIt(shortened) > available && segments.length > 1) {
        const worse = Math.max(...segments.map((s) => s.expendable));
        segments = segments.filter((s) => s.expendable !== worse);
        shortened = shorten(segments, available);
    }
    return measureIt(shortened) > available ? undefined : shortened;
}

// With consumption a margin is left on the right too.
function availableIn(data: Data, width: number) {
    return width - visibleWidth(MARGIN) * (data.consumption ? 2 : 1);
}

function paintGroup(segments: Segment[], separator: string, paint: Paint) {
    return segments
        .map(({ parts }) => parts.map(([color, text]) => paint(color, text)).join(""))
        .join(paint("dim", separator));
}

// Pi fails if a line exceeds the terminal's width.
export function drawLine(data: Data, width: number, paint: Paint) {
    const available = availableIn(data, width);
    if (available < 1) {
        return "";
    }
    const segments = distribute(data, available);
    // Only "qode" is left and it does not even fit.
    if (!segments) {
        return MARGIN + paint("logo", trim(NAME, available, "end"));
    }
    const { left, right } = groups(segments);
    const line = MARGIN + paintGroup(left, SEPARATOR, paint);
    if (!right.length) {
        return line;
    }
    const gap = available - measureGroup(left, SEPARATOR) - measureGroup(right, RIGHT_SEPARATOR);
    return line + " ".repeat(gap) + paintGroup(right, RIGHT_SEPARATOR, paint) + MARGIN;
}

// Where each visible segment of the line ends up, on row 0.
export function lineZones(data: Data, width: number): Zone[] {
    const available = availableIn(data, width);
    const segments = available < 1 ? [] : (distribute(data, available) ?? []);
    const { left, right } = groups(segments);
    const zones: Zone[] = [];
    const locate = (group: Segment[], separator: string, from: number) => {
        let col = from;
        for (const segmentPart of group) {
            const segmentWidth = measureGroup([segmentPart], separator);
            zones.push({ id: segmentPart.id, row: 0, col, width: segmentWidth, height: 1 });
            col += segmentWidth + visibleWidth(separator);
        }
    };
    const start = visibleWidth(MARGIN);
    locate(left, SEPARATOR, start);
    locate(right, RIGHT_SEPARATOR, start + available - measureGroup(right, RIGHT_SEPARATOR));
    return zones;
}
