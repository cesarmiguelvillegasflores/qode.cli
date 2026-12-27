import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { drawBlock } from "../../shared/agentBlock.ts";
import { paintRgb } from "../../shared/null/icon.ts";
import type { AgentArt } from "../../shared/null/icon.ts";
import { agentRgb } from "../../shared/roles.ts";
import { iconOf, isUnderway, nameOf } from "../../shared/subagents.ts";
import type { Run } from "../../shared/subagents.ts";
import { escapeLine, trim } from "../../shared/text.ts";
import { INNER } from "./box.ts";
import type { Line } from "./box.ts";
import { texts } from "./texts.ts";

export interface Subagents {
    runs: readonly Run[];
    // Those whose null is still on its way to the panel.
    arriving: ReadonlySet<string>;
    art: AgentArt;
    now: number;
}

export interface SubagentsDrawing {
    lines: Line[];
    // The run of each line, for the clicks.
    ids: (string | undefined)[];
    // The first row of each null, for those that are coming.
    slots: { id: string; row: number }[];
}

// Those at work first, in the order they came; then the finished, newest first.
function inOrder(runs: readonly Run[]) {
    return [...runs.filter(isUnderway), ...runs.filter((run) => !isUnderway(run)).reverse()];
}

/** The rows with every one of them as a null of `rows` rows, with a free row between two. */
export function fullRows(count: number, rows: number) {
    return count === 0 ? 0 : count * (rows + 1) - 1;
}

/** Each subagent with its null, in `height` rows at most: those that do not fit, in a line. */
export function drawSubagents({ runs, arriving, art, now }: Subagents, height: number, theme: Theme): SubagentsDrawing {
    const ordered = inOrder(runs);
    const count = ordered.length;
    const rowsWith = (blocks: number) =>
        blocks === count ? fullRows(count, art.rows) : blocks * (art.rows + 1) + count - blocks;
    let blocks = count;
    while (blocks > 0 && rowsWith(blocks) > height) {
        blocks--;
    }

    const drawing: SubagentsDrawing = { lines: [], ids: [], slots: [] };
    const add = (line: string, id?: string) => {
        drawing.lines.push(line);
        drawing.ids.push(id);
    };
    ordered.forEach((run, i) => {
        if (i < blocks) {
            drawing.slots.push({ id: run.id, row: drawing.lines.length });
            const block = drawBlock(run, INNER, { theme, art, now, empty: arriving.has(run.id) });
            block.forEach((line) => add(line, run.id));
            if (i < count - 1) {
                add("", run.id);
            }
            return;
        }
        const [icon, color] = iconOf(run);
        const name = paintRgb(theme, agentRgb(run.agent, theme), nameOf(run));
        const title = trim(escapeLine(run.title), Math.max(1, INNER - visibleWidth(name) - 3), "end");
        add(`${theme.fg(color, icon)} ${name} ${theme.fg("muted", title)}`, run.id);
    });

    // The ones left out of all.
    if (drawing.lines.length > height) {
        const fitting = Math.max(0, height - 1);
        const hidden = count - new Set(drawing.ids.slice(0, fitting)).size;
        drawing.lines.length = fitting;
        drawing.ids.length = fitting;
        add(theme.fg("dim", texts().after(hidden)));
    }
    return drawing;
}
