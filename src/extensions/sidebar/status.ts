import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { LAZYGIT_KEY, SESSIONS_KEY, keyName } from "../../shared/shortcuts.ts";
import { LEVEL_COLOR } from "../../shared/model.ts";
import type { Level } from "../../shared/model.ts";
import { MODE_COLOR } from "../../shared/mode.ts";
import type { Mode } from "../../shared/mode.ts";
import { escapeLine, trim } from "../../shared/text.ts";
import type { Zone } from "../../shared/zones.ts";
import { INNER } from "./box.ts";
import type { Line } from "./box.ts";
import type { Integration } from "./integration.ts";
import { onBothSides } from "./list.ts";
import { texts } from "./texts.ts";

export interface Status {
    // El nombre de su carpeta, y la ruta entera.
    project: string;
    folder: string;
    branch?: string | undefined;
    model?: string | undefined;
    // Solo en modelos con razonamiento.
    level?: Level | undefined;
    mode: Mode;
    // El título de la sesión, vacío mientras no tenga.
    session: string;
    mcp: readonly Integration[];
    plugins: readonly Integration[];
}

// Cuánto se resume cuando falta alto, de menos a más.
export const DETAILS = ["full", "projectOnly"] as const;
export type Detail = (typeof DETAILS)[number];

// `fila` cuenta desde la primera línea y `col`, desde el principio de ella.
export type StatusZone = Zone;

const SEPARATOR = " · ";
// Filas que puede ocupar cada lista de integraciones.
const LIST_ROWS = 3;

// El signo distingue los estados también sin color.
const MARKERS: Record<Integration["status"], [sign: string, color: ThemeColor]> = {
    list: ["●", "success"],
    connecting: ["◐", "warning"],
    down: ["○", "error"],
};

/**
 * Las líneas del panel STATS, con cada etiqueta y su dato en la misma fila, y dónde
 * queda lo que null señala.
 */
export function drawStatus(status: Status, detail: Detail, theme: Theme) {
    const t = texts();
    const lines: Line[] = [];
    const zones: StatusZone[] = [];

    const labels = [t.project, t.path, t.branch, t.model, t.mode, t.session, "MCP", "Plugins"];
    const indentation = Math.max(...labels.map(visibleWidth)) + 2;
    const isFree = INNER - indentation;
    // Un dato puede seguir en más filas, sin repetir la etiqueta.
    const put = (label: string, ...data: Line[]) =>
        lines.push(...data.map((datum, i) => theme.fg("muted", (i === 0 ? label : "").padEnd(indentation)) + datum));
    // Con flechas: un marco taparía las filas de al lado.
    const pointTo = (id: string, draw: () => void) => {
        const row = lines.length;
        draw();
        zones.push({ id, row, col: 0, width: INNER, height: lines.length - row, border: "arrows" });
    };

    put(t.project, theme.fg("text", theme.bold(trim(escapeLine(status.project), isFree, "end"))));
    put(t.path, theme.fg("text", trim(escapeLine(status.folder), isFree, "start")));
    // Con el atajo de lo que abre, a la derecha.
    const withShortcut = (label: string, datum: string, color: ThemeColor, key: string) => {
        const shortcut = keyName(key);
        const spot = isFree - visibleWidth(shortcut) - 2;
        put(label, theme.fg(color, trim(datum, spot, "end")));
        lines.push(onBothSides(lines.pop()!, theme.fg("muted", shortcut)));
    };
    const { branch, session } = status;
    if (branch !== undefined) {
        pointTo("branch", () => withShortcut(t.branch, escapeLine(branch), "text", LAZYGIT_KEY));
    }
    // Si no cabe, se recorta el modelo: el nivel es lo que se cambia a menudo.
    const level = status.model === undefined ? undefined : status.level;
    const spot = isFree - (level ? SEPARATOR.length + level.length : 0);
    const model = trim(status.model === undefined ? t.noModel : escapeLine(status.model), spot, "end");
    put(
        t.model,
        theme.fg(status.model === undefined ? "dim" : "text", model) +
            (level ? theme.fg("dim", SEPARATOR) + theme.fg(LEVEL_COLOR[level], level) : ""),
    );
    put(t.mode, theme.fg(MODE_COLOR[status.mode], status.mode));
    pointTo("session", () =>
        withShortcut(t.session, escapeLine(session) || t.newSessionFlag, session === "" ? "dim" : "text", SESSIONS_KEY),
    );
    if (detail === "full") {
        pointTo("integrations", () => {
            put("MCP", ...drawList(status.mcp, isFree, theme));
            put("Plugins", ...drawList(status.plugins, isFree, theme));
        });
    }
    return { lines, zones };
}

// «● docs  ◐ sentry», en las filas que haga falta. Si no caben todas en
// `FILAS_LISTA`, la última dice cuántas quedan.
function drawList(list: readonly Integration[], width: number, theme: Theme): Line[] {
    const t = texts();
    if (list.length === 0) {
        return [theme.fg("dim", t.noneOf)];
    }
    return share(list, width).map(({ items, hiddenOnes }) =>
        [
            ...items.map(({ name, status }) => {
                const [sign, color] = MARKERS[status];
                return `${theme.fg(color, sign)} ${theme.fg("text", name)}`;
            }),
            ...(hiddenOnes > 0 ? [theme.fg("dim", t.others(hiddenOnes))] : []),
        ].join("  "),
    );
}

interface ListRow {
    items: Integration[];
    hiddenOnes: number;
}

function share(list: readonly Integration[], width: number): ListRow[] {
    const measures = ({ name }: Integration) => visibleWidth(name) + 2;
    const rows: ListRow[] = [];
    let busy = 0;
    for (const [i, original] of list.entries()) {
        const item = { ...original, name: trim(escapeLine(original.name), width - 2, "end") };
        const row = rows.at(-1);
        if (row && busy + 2 + measures(item) <= width) {
            row.items.push(item);
            busy += 2 + measures(item);
        } else if (rows.length < LIST_ROWS) {
            rows.push({ items: [item], hiddenOnes: 0 });
            busy = measures(item);
        } else {
            // El aviso necesita sitio: quita los que haga falta de la última fila.
            row!.hiddenOnes = list.length - i;
            while (busy + 2 + visibleWidth(texts().others(row!.hiddenOnes)) > width && row!.items.length > 0) {
                busy -= measures(row!.items.pop()!) + 2;
                row!.hiddenOnes++;
            }
            break;
        }
    }
    return rows;
}
