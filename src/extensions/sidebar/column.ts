import type { Theme } from "@earendil-works/pi-coding-agent";
import { CHANGES_PANEL_KEY, PROCESSES_KEY, keyName } from "../../shared/shortcuts.ts";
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
import { share } from "./layout.ts";
import type { Request } from "./layout.ts";
import { texts } from "./texts.ts";
import { totalCount, drawTodos } from "./todos.ts";

// Con menos columnas, la conversación las necesita; con menos filas, no caben.
export const MIN_COLUMNS = 114;
export const MIN_ROWS = 21;
// Los dos bordes de un panel.
const BORDERS = 2;
// Las líneas de una lista con las que ya se puede usar (con ellas caben todos los
// paneles en FILAS_MINIMAS), y las que se quieren ver antes de que otro panel ocupe
// más.
const MIN_LINES: Record<Exclude<Panel, "status">, number> = { changes: 2, processes: 1, todos: 2 };
const COMFORTABLE_LINES = 6;

export function hasRoom(columnCount: number, rows: number) {
    return columnCount >= MIN_COLUMNS && rows >= MIN_ROWS;
}

/**
 * Lo que queda para la conversación y el chat junto a la columna. Con un ancho que
 * ya la tiene descontada no resta otra vez: al medirse, unas partes dibujan otras.
 */
export function widthBeside(width: number, columnCount: number) {
    // Una columna libre a cada lado: la de la derecha es de la barra de
    // desplazamiento.
    return Math.min(width, columnCount - WIDTH - 2);
}

export interface Content {
    status: Status;
    tasks: readonly Task[];
    processes: readonly ProcessInfo[];
    // undefined mientras se leen.
    files: readonly SeenFile[] | undefined;
    // Con el teclado en la lista de cambios, el archivo en el que está.
    focus?: { option: string | undefined } | undefined;
}

// Las filas de cada panel, con sus bordes.
function arrange(content: Content, height: number, theme: Theme): ReadonlyMap<Panel, number> {
    const { files, processes, tasks } = content;
    const listRows = {
        changes: rowsOf(changeList(files, theme)),
        processes: processes.length,
        todos: drawTodos(tasks, Infinity, theme).length,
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
            comfortable: Math.min(lines, COMFORTABLE_LINES) + BORDERS,
        };
    });
    return share(requests, height);
}

// Lo que se puede pulsar: la rama o la sesión del panel STATS, un proceso o un archivo de los cambios.
export type Action = { kind: "lazygit" } | { kind: "sessions" } | { kind: "processes"; pid?: number } | { kind: "change"; option: string };

export interface Button {
    action: Action;
    row: number;
    col: number;
    width: number;
    height: number;
}

export interface Column {
    // Todas de ANCHO.
    lines: string[];
    // Con la fila y la columna contadas desde la esquina de la columna, como
    // los botones.
    zones: Zone[];
    buttons: Button[];
}

// Lo que abre cada fila de STATS que se puede pulsar.
const OPENS: Record<string, Action> = { branch: { kind: "lazygit" }, session: { kind: "sessions" } };

// La que lleva a cada panel.
const KEYS: Partial<Record<Panel, string>> = { changes: CHANGES_PANEL_KEY, processes: PROCESSES_KEY };

// La zona de cada panel, para que null lo señale.
const ZONES: Record<Panel, string> = {
    status: "status",
    changes: "changes",
    processes: "processes",
    todos: "tasks",
};

/** Los paneles, uno sobre otro desde arriba, en `alto` filas como mucho. */
export function drawColumn(
    content: Content,
    height: number,
    theme: Theme,
    border: (text: string) => string,
): Column {
    const column: Column = { lines: [], zones: [], buttons: [] };
    const t = texts();
    for (const [panel, rows] of arrange(content, height, theme)) {
        const { lines, counter, zones = [], buttons = [] } = drawContent(panel, content, rows - BORDERS, theme);
        const title = theme.fg("accent", theme.bold(t.panels[panel]));
        const key = KEYS[panel];
        // El único que toma el teclado. Mientras lo tiene, su borde lo dice.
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
    }
    return column;
}

interface Drawing {
    lines: Line[];
    // Cuánto hay, para la esquina del panel. Sin pintar.
    counter?: string;
    // Con la fila contada desde la primera línea.
    buttons?: Pick<Button, "action" | "row" | "height">[];
    zones?: StatusZone[];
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
        case "processes": {
            const lines = drawProcesses(processes, height, theme);
            return {
                lines,
                counter: texts().underway(processes.filter(({ isPaused }) => !isPaused).length),
                // La última fila puede decir cuántos faltan: abre el panel sin elegir ninguno.
                buttons: lines.map((_, row) => {
                    const pid = lines.length < processes.length && row === height - 1 ? undefined : processes[row]?.pid;
                    return { action: { kind: "processes", ...(pid !== undefined && { pid }) }, row, height: 1 };
                }),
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
