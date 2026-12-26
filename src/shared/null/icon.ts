import type { Theme } from "@earendil-works/pi-coding-agent";
import { getCapabilities, getCellDimensions } from "@earendil-works/pi-tui";
import type { TUI } from "@earendil-works/pi-tui";
import { activityOf } from "../activity.ts";
import { MOST_CELLS, imageLines } from "../kitty.ts";
import { MINI_WIDTH, SPRITE } from "../pet.ts";
import { agentRgb } from "../roles.ts";
import type { Rgb } from "../roles.ts";
import type { Run } from "../subagents.ts";
import { OBJECT_WIDTH, drawPose, frameOf, paintPose } from "./poses.ts";
import { drawSize, MINI_SIZE, strokeOf } from "./size.ts";

// The null of a subagent. On a terminal that draws images, it is the sprite pixel by pixel, the
// size of an icon; on the others, the miniature in characters, the smallest that keeps its eyes.

export interface AgentArt {
    // Columns and rows it takes.
    width: number;
    rows: number;
    isImage: boolean;
    /** Its lines: at work, doing what its tool does; otherwise, standing still. */
    draw(run: Run, theme: Theme, now: number): string[];
}

export function textArt(environment: NodeJS.ProcessEnv): AgentArt {
    const stroke = strokeOf(environment);
    return {
        width: MINI_WIDTH + OBJECT_WIDTH,
        rows: 4,
        isImage: false,
        draw(run, theme, now) {
            const paint = (text: string) => paintRgb(theme, agentRgb(run.agent, theme), text);
            if (run.status !== "running") {
                return drawSize(MINI_SIZE, stroke).map((line) => paint(line) + " ".repeat(OBJECT_WIDTH));
            }
            const canvas = drawPose(run.tool ? activityOf(run.tool) : "thinking", now - (run.startedAt ?? now));
            return paintPose(canvas, MINI_WIDTH + OBJECT_WIDTH, stroke, paint, (text) => theme.fg("text", text));
        },
    };
}

/** Paints with an exact color, or as near as the terminal can. */
export function paintRgb(theme: Theme, rgb: Rgb, text: string) {
    return theme.getColorMode?.() === "truecolor" ? `\x1b[38;2;${rgb.join(";")}m${text}\x1b[39m` : theme.fg("warning", text);
}

const ICON_ROWS = 2;
// The sprite and the canvas of a pose, in the sprite's pixels and in dots.
const SPRITE_WIDTH = SPRITE[0]!.length;
const POSE = { width: (MINI_WIDTH + OBJECT_WIDTH) * 2, height: 16 };

// Each pixel of the sprite, or dot of a pose, is a square of whole pixels: it is never
// stretched or blurred. The scale is that which makes null about two cells wide.
export function raster(cellWidth: number, cellHeight: number) {
    const scale = Math.max(1, Math.round((2 * cellWidth) / SPRITE_WIDTH));
    const columns = Math.min(MOST_CELLS, Math.ceil((POSE.width * 2 * scale) / cellWidth));
    const width = columns * cellWidth;
    const height = ICON_ROWS * cellHeight;

    function paint(map: readonly (readonly (Rgb | undefined)[])[], size: number) {
        const pixels = Buffer.alloc(width * height * 4);
        const left = Math.floor((width - map[0]!.length * size) / 2);
        const top = Math.floor((height - map.length * size) / 2);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const color = map[Math.floor((y - top) / size)]?.[Math.floor((x - left) / size)];
                if (color) {
                    pixels.set([...color, 255], (y * width + x) * 4);
                }
            }
        }
        return pixels;
    }

    return { scale, columns, width, height, paint };
}

function imageArt(tui: TUI): AgentArt {
    const size = () => {
        const { widthPx, heightPx } = getCellDimensions();
        return raster(widthPx, heightPx);
    };

    function show(key: string, draw: (image: ReturnType<typeof raster>) => Buffer) {
        const image = size();
        return imageLines(tui, `${key} ${image.width}×${image.height}`, image.columns, ICON_ROWS, () => ({
            rgba: draw(image),
            width: image.width,
            height: image.height,
        }));
    }

    return {
        get width() {
            return size().columns;
        },
        rows: ICON_ROWS,
        isImage: true,
        draw(run, theme, now) {
            const color = agentRgb(run.agent, theme);
            if (run.status !== "running") {
                return show(`still ${color}`, ({ paint, scale }) =>
                    paint(
                        SPRITE.map((row) => [...row].map((dot) => (dot === "#" ? color : undefined))),
                        scale,
                    ),
                );
            }
            const activity = run.tool ? activityOf(run.tool) : "thinking";
            const elapsed = now - (run.startedAt ?? now);
            const ink = theme.appearance === "light" ? DARK_INK : LIGHT_INK;
            return show(`${activity} ${frameOf(activity, elapsed)} ${color}`, ({ paint, scale }) =>
                paint(
                    drawPose(activity, elapsed).map((row) =>
                        row.map((dot) => (dot === "null" ? color : dot === "obj" ? ink : undefined)),
                    ),
                    scale * 2,
                ),
            );
        },
    };
}

// What null carries: the text's color, which an image cannot take from the terminal.
const LIGHT_INK: Rgb = [220, 222, 228];
const DARK_INK: Rgb = [40, 42, 50];

export function agentArt(tui: TUI, environment: NodeJS.ProcessEnv): AgentArt {
    return getCapabilities().images === "kitty" ? imageArt(tui) : textArt(environment);
}
