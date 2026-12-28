import type { Theme } from "@earendil-works/pi-coding-agent";
import { AGENTS_KEY, CHANGES_PANEL_KEY, PROCESSES_KEY, SESSIONS_KEY, keyName } from "../../shared/shortcuts.ts";
import { isUnderway } from "../../shared/subagents.ts";
import type { ProcessInfo } from "../../shared/processes.ts";
import type { Task } from "../../shared/tasks.ts";
import type { Zone } from "../../shared/zones.ts";
import { changeList } from "./changes.ts";
import type { SeenFile } from "./changes.ts";
import { WIDTH, framing } from "./box.ts";
import type { Line } from "./box.ts";
import { DETAILS, drawStatus } from "./status.ts";
import type { Status, StatusZone } from "./status.ts";
import { drawList, rowsOf, isCurrent } from "./list.ts";
import { PANELS } from "./panels.ts";
import type { Panel } from "./panels.ts";
import { drawProcesses } from "./processes.ts";
import { drawSessions } from "./sessions.ts";
import type { Sessions } from "./sessions.ts";
import { drawSubagents, fullRows } from "./subagents.ts";
import type { Subagents } from "./subagents.ts";
import { share } from "./layout.ts";
import type { Request } from "./layout.ts";
import { texts } from "./texts.ts";
import { totalCount, drawTodos } from "./todos.ts";

// With fewer columns, the conversation needs them; with fewer rows, they do not fit.
export const MIN_COLUMNS = 114;
export const MIN_ROWS = 21;
// The two borders of a panel.
const BORDERS = 2;
// The lines of a list with which it can already be used (with them all panels fit in MIN_ROWS),
// and those wanted in view before another panel takes more.
const MIN_LINES: Record<Exclude<Panel, "status">, number> = { sessions: 2, changes: 2, processes: 1, subagents: 1, todos: 2 };
const COMFORTABLE_LINES = 6;
// Those worth showing with their null before another panel takes more rows.
const COMFORTABLE_SUBAGENTS = 2;

export function hasRoom(columnCount: number, rows: number) {
    return columnCount >= MIN_COLUMNS && rows >= MIN_ROWS;
}

/**
 * What is left for the conversation and the chat beside the column. With a width that already
 * has it subtracted it does not subtract again: while measuring themselves, some parts draw
 * others.
 */
export function widthBeside(width: number, columnCount: number) {
    // A free column on each side: the right one belongs to the scrollbar.
    return Math.min(width, columnCount - WIDTH - 2);
}

export interface Content {
    status: Status;
    tasks: readonly Task[];
    processes: readonly ProcessInfo[];
    // undefined while they are read.
    files: readonly SeenFile[] | undefined;
    subagents?: Subagents | undefined;
    // The project's open sessions, this one included.
    sessions?: Sessions | undefined;
    // With the keyboard in the changes list, the file it is on.
    focus?: { option: string | undefined } | undefined;
}

// The rows of each panel, with its borders.
function arrange(content: Content, height: number, theme: Theme): ReadonlyMap<Panel, number> {
    const { files, processes, tasks } = content;
    const open = content.sessions?.length ?? 0;
    const listRows = {
        // With only this one there is nothing to tell. One row more, for the agents' screen.
        sessions: open > 1 ? open + 1 : 0,
        changes: rowsOf(changeList(files, theme)),
        processes: processes.length,
        todos: drawTodos(tasks, Infinity, theme).length,
        subagents: fullRows(content.subagents?.runs.length ?? 0, content.subagents?.art.rows ?? 0),
    };
    const visibleOnes = PANELS.filter((panel) => panel === "status" || listRows[panel] > 0);
    const requests = visibleOnes.map((panel): Request => {
        if (panel === "status") {
            const elevations = DETAILS.map(
                (detail) => drawStatus(content.status, detail, theme).lines.length + BORDERS,
            );
            elevations.sort((a, b) => a - b);
            return { panel, elevations, comfortable: elevations[0]! };
        }
        const lines = listRows[panel];
        const minimum = Math.min(lines, MIN_LINES[panel]);
        return {
            panel,
            elevations: Array.from({ length: lines - minimum + 1 }, (_, i) => minimum + i + BORDERS),
            comfortable:
                Math.min(
                    lines,
                    panel === "subagents"
                        ? fullRows(COMFORTABLE_SUBAGENTS, content.subagents!.art.rows)
                        : COMFORTABLE_LINES,
                ) + BORDERS,
        };
    });
    // Sessions are the first to be left out: they are also a key away.
    return share([...requests.filter(({ panel }) => panel !== "sessions"), ...requests.filter(({ panel }) => panel === "sessions")], height);
}

// What can be clicked: the branch or the session in the STATS panel, a process or a file of the
// changes.
export type Action = { kind: "lazygit" } | { kind: "sessions" } | { kind: "jump"; pid: number } | { kind: "addons" } | { kind: "processes"; pid?: number } | { kind: "change"; option: string } | { kind: "subagents"; id?: string };

export interface Button {
    action: Action;
    row: number;
    col: number;
    width: number;
    height: number;
}

export interface Column {
    // All WIDTH wide.
    lines: string[];
    // With the row and column counted from the column's corner, like the buttons.
    zones: Zone[];
    buttons: Button[];
    // The first row of each subagent's null, counted the same way.
    slots: { id: string; row: number }[];
}

// What each clickable STATS row opens.
const OPENS: Record<string, Action> = {
    branch: { kind: "lazygit" },
    session: { kind: "sessions" },
    integrations: { kind: "addons" },
};

// The one that leads to each panel.
const KEYS: Partial<Record<Panel, string>> = {
    sessions: SESSIONS_KEY,
    changes: CHANGES_PANEL_KEY,
    processes: PROCESSES_KEY,
    subagents: AGENTS_KEY,
};

// Each panel's zone, so null can point at it.
const ZONES: Record<Panel, string> = {
    status: "status",
    sessions: "sessions",
    changes: "changes",
    processes: "processes",
    subagents: "subagents",
    todos: "tasks",
};

/** The panels, one above another from the top, in `height` rows at most. */
export function drawColumn(
    content: Content,
    height: number,
    theme: Theme,
    border: (text: string) => string,
): Column {
    const column: Column = { lines: [], zones: [], buttons: [], slots: [] };
    const t = texts();
    const heights = arrange(content, height, theme);
    for (const panel of PANELS) {
        const rows = heights.get(panel);
        if (rows === undefined) {
            continue;
        }
        const { lines, counter, zones = [], buttons = [], slots = [] } = drawContent(panel, content, rows - BORDERS, theme);
        const title = theme.fg("accent", theme.bold(t.panels[panel]));
        const key = KEYS[panel];
        // The only one that takes the keyboard. While it has it, its border says so.
        const isChanges = panel === "changes";
        const data = [counter, key && keyName(key)].filter((datum) => datum !== undefined);
        const corner = data.length > 0 ? theme.fg("muted", data.join(" · ")) : undefined;
        const theirs = isChanges && content.focus ? (text: string) => theme.fg("accent", text) : border;
        const row = column.lines.length;
        column.lines.push(...framing(theme, theirs, title, corner, lines));
        const spot = { col: 0, width: WIDTH };
        column.zones.push(
            { id: ZONES[panel], row, ...spot, height: lines.length + BORDERS, border: "inside" },
            ...zones.map((zone): Zone => ({ ...zone, row: row + 1 + zone.row, ...spot })),
        );
        column.buttons.push(...buttons.map((button): Button => ({ ...button, row: row + 1 + button.row, ...spot })));
        column.slots.push(...slots.map((slot) => ({ ...slot, row: row + 1 + slot.row })));
    }
    return column;
}

interface Drawing {
    lines: Line[];
    // How much there is, for the panel's corner. Unpainted.
    counter?: string;
    // With the row counted from the first line.
    buttons?: Pick<Button, "action" | "row" | "height">[];
    zones?: StatusZone[];
    slots?: Column["slots"];
}

function drawContent(panel: Panel, content: Content, height: number, theme: Theme): Drawing {
    const { status, tasks, processes, files, focus: focusTarget } = content;
    switch (panel) {
        case "status": {
            const options = DETAILS.map((detail) => drawStatus(status, detail, theme));
            const drawing = options.find(({ lines }) => lines.length <= height) ?? options.at(-1)!;
            return {
                ...drawing,
                buttons: drawing.zones.flatMap(({ id, row, height }) => {
                    const action = OPENS[id];
                    return action ? [{ action, row, height }] : [];
                }),
            };
        }
        case "sessions": {
            const { lines, targets } = drawSessions(content.sessions!, height, theme);
            return {
                lines,
                counter: String(content.sessions!.length),
                buttons: targets.flatMap((target, row) => {
                    const action: Action | undefined =
                        target === "agents" ? { kind: "subagents" } : target && { kind: "jump", pid: target.pid };
                    return action ? [{ action, row, height: 1 }] : [];
                }),
            };
        }
        case "processes": {
            const lines = drawProcesses(processes, height, theme);
            return {
                lines,
                counter: texts().underway(processes.filter(({ isPaused }) => !isPaused).length),
                // The last row can say how many are missing: it opens the panel without
                // choosing any.
                buttons: lines.map((_, row) => {
                    const pid = lines.length < processes.length && row === height - 1 ? undefined : processes[row]?.pid;
                    return { action: { kind: "processes", ...(pid !== undefined && { pid }) }, row, height: 1 };
                }),
            };
        }
        case "subagents": {
            const { lines, ids, slots } = drawSubagents(content.subagents!, height, theme);
            const underway = content.subagents!.runs.filter(isUnderway).length;
            return {
                lines,
                slots,
                ...(underway > 0 && { counter: texts().underway(underway) }),
                buttons: ids.map((id, row) => ({ action: { kind: "subagents", ...(id && { id }) }, row, height: 1 })),
            };
        }
        case "todos":
            return { lines: drawTodos(tasks, height, theme), counter: totalCount(tasks) };
        case "changes": {
            const list = changeList(files, theme);
            const { lines, ids } = drawList(list, height, focusTarget && isCurrent(list, focusTarget.option), theme);
            return {
                lines,
                ...(files?.length && { counter: texts().files(files.length) }),
                buttons: ids.map((option, row) => ({ action: { kind: "change", option }, row, height: 1 })),
            };
        }
    }
}
