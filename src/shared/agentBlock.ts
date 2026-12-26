import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { activityOf } from "./activity.ts";
import type { Stroke } from "./dots.ts";
import { OBJECT_WIDTH, drawPose, paintPose } from "./null/poses.ts";
import { drawSize, MINI_SIZE } from "./null/size.ts";
import { MINI_WIDTH } from "./pet.ts";
import { agentColor } from "./roles.ts";
import { doingOf, factsOf, iconOf, nameOf } from "./subagents.ts";
import type { Run } from "./subagents.ts";
import { escapeLine, trim } from "./text.ts";

// A subagent as its own null, in its color, with what it is doing beside it. The side panel and
// the subagents' screen draw it the same way.

export const BLOCK_ROWS = 4;
// null and what it carries, and a free column.
const DRAWING = MINI_WIDTH + OBJECT_WIDTH + 1;
export const MIN_BLOCK_WIDTH = DRAWING + 12;

export interface BlockOptions {
    theme: Theme;
    stroke: Stroke;
    now: number;
    // Its null is still on the way.
    empty?: boolean;
}

/** The four rows of a run, of `width` columns at most. */
export function drawBlock(run: Run, width: number, { theme, stroke, now, empty }: BlockOptions): string[] {
    const color = agentColor(run.agent);
    const paint = (text: string) => theme.fg(color, text);
    const drawing = empty ? [] : nullRows(run, stroke, paint, theme, now);
    const room = Math.max(0, width - DRAWING);
    const cut = (text: string) => trim(text, room, "end");
    const [icon, iconColor] = iconOf(run);
    // The time goes with what it is doing, so the spending fits on its own line.
    const facts = factsOf(run, now);
    const time = run.startedAt === undefined ? "" : ` · ${facts.shift()}`;
    const text = [
        `${theme.fg(iconColor, icon)} ${theme.fg(color, theme.bold(trim(nameOf(run), room - 2, "end")))}`,
        theme.fg("text", cut(escapeLine(run.title))),
        theme.fg("muted", trim(doingOf(run), Math.max(1, room - visibleWidth(time)), "end") + time),
        theme.fg("dim", cut(facts.join(" · "))),
    ];
    return text.map((line, row) => {
        const left = drawing[row] ?? "";
        return left + " ".repeat(DRAWING - visibleWidth(left)) + line;
    });
}

// While it works, the pose of its tool; otherwise, standing still.
function nullRows(run: Run, stroke: Stroke, paint: (text: string) => string, theme: Theme, now: number) {
    if (run.status !== "running") {
        return drawSize(MINI_SIZE, stroke).map(paint);
    }
    const activity = run.tool ? activityOf(run.tool) : "thinking";
    const canvas = drawPose(activity, now - (run.startedAt ?? now));
    return paintPose(canvas, MINI_WIDTH + OBJECT_WIDTH, stroke, paint, (text) => theme.fg("text", text));
}
