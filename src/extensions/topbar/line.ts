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

// Lo que se lleva consumido, a la derecha de la barra.
export interface Consumption {
    // Porcentaje de la ventana de contexto, o null si aún no se conoce.
    context: number | null;
    cost: number;
    // Tokens por segundo de la última respuesta, o null si aún no hay ninguna.
    speed?: number | null;
    usage?: Usage | undefined;
    // Momento con el que se calcula cuánto falta para cada reinicio.
    now: number;
}

export interface Data {
    folder: string;
    branch?: string | undefined;
    model?: string | undefined;
    // Solo en modelos con razonamiento.
    level?: Level | undefined;
    consumption?: Consumption | undefined;
}

type Token =
    | Extract<Role, "logo" | "cost">
    | Extract<ThemeColor, "dim" | "muted" | "text" | "scrollbarTrack" | `thinking${string}`>;
// Un número es un punto del degradado de las barras, de 0 (vacío) a 1 (lleno).
export type Color = Token | number;
export type Paint = (color: Color, text: string) => string;

type Part = [Color, string];

// Nombre de cada segmento en las zonas que la barra publica para la bienvenida.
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
    // Parte que puede recortarse por el inicio: de una ruta importa el final.
    trimmable?: number;
    // Al faltar sitio se quitan primero los de número más alto.
    expendable: number;
    // Va en el grupo alineado a la derecha.
    right?: boolean;
}

const NAME = "qode.cli";
const MARGIN = " ";
const SEPARATOR = " · ";
const RIGHT_SEPARATOR = " ◇ ";
// Espacio mínimo entre lo de la izquierda y lo de la derecha.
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

// «ctx ■■■■■■■■ 72%»: cada celda llena lleva el color de su punto del
// degradado, y el número el del punto al que llega. En compacto, sin celdas.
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
        // Lo primero que se quita: es lo menos necesario.
        segments.push({
            id: "speed",
            parts: [[speed === null ? "dim" : "muted", formatSpeed(speed)]],
            expendable: 3.5,
            right: true,
        });
    }
    if (usage && "windows" in usage && usage.windows.length) {
        // Todas las ventanas forman un solo segmento: se quitan juntas.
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

// Acorta las rutas, en el orden en que aparecen, sin bajar de un mínimo.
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

// Los segmentos que caben en `disponible` columnas, o undefined si ni
// siquiera cabe «qode». Primero se acorta la carpeta, luego se quitan las
// barras del consumo y, si no basta, segmentos.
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

// Con consumo se deja también un margen a la derecha.
function availableIn(data: Data, width: number) {
    return width - visibleWidth(MARGIN) * (data.consumption ? 2 : 1);
}

function paintGroup(segments: Segment[], separator: string, paint: Paint) {
    return segments
        .map(({ parts }) => parts.map(([color, text]) => paint(color, text)).join(""))
        .join(paint("dim", separator));
}

// Pi falla si una línea supera el ancho de la terminal.
export function drawLine(data: Data, width: number, paint: Paint) {
    const available = availableIn(data, width);
    if (available < 1) {
        return "";
    }
    const segments = distribute(data, available);
    // Solo queda «qode» y ni siquiera cabe.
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

// Dónde queda cada segmento visible de la línea, en la fila 0.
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
