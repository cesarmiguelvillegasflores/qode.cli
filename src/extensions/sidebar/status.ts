import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { LAZYGIT_KEY, SESSIONS_KEY, keyName } from "../../shared/shortcuts.ts";
import { LEVEL_COLOR } from "../../shared/model.ts";
import type { Level } from "../../shared/model.ts";
import type { ProfileNotice } from "../../shared/profiles.ts";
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
    // The name of its folder, and the whole path.
    project: string;
    folder: string;
    branch?: string | undefined;
    model?: string | undefined;
    // Only on models with reasoning.
    level?: Level | undefined;
    // Which profile gives each role its model (/qode:profiles).
    profile: ProfileNotice;
    mode: Mode;
    // The session's title, empty while it has none.
    session: string;
    mcp: readonly Integration[];
    plugins: readonly Integration[];
}

// How much is summarized when height is short, from least to most.
export const DETAILS = ["full", "projectOnly"] as const;
export type Detail = (typeof DETAILS)[number];

// `row` counts from the first line and `col`, from its start.
export type StatusZone = Zone;

const SEPARATOR = " · ";
// Rows each list of integrations can take.
const LIST_ROWS = 3;

// The sign tells the statuses apart without color too.
const MARKERS: Record<Integration["status"], [sign: string, color: ThemeColor]> = {
    list: ["●", "success"],
    connecting: ["◐", "warning"],
    down: ["○", "error"],
};

/**
 * The lines of the STATS panel, with each label and its datum on the same row, and where what
 * null points at ends up.
 */
export function drawStatus(status: Status, detail: Detail, theme: Theme) {
    const t = texts();
    const lines: Line[] = [];
    const zones: StatusZone[] = [];

    const labels = [t.project, t.path, t.branch, t.model, t.profile, t.mode, t.session, "MCP", "Plugins"];
    const indentation = Math.max(...labels.map(visibleWidth)) + 2;
    const isFree = INNER - indentation;
    // A datum can go on for more rows, without repeating the label.
    const put = (label: string, ...data: Line[]) =>
        lines.push(...data.map((datum, i) => theme.fg("muted", (i === 0 ? label : "").padEnd(indentation)) + datum));
    // With arrows: a frame would cover the rows beside it.
    const pointTo = (id: string, draw: () => void) => {
        const row = lines.length;
        draw();
        zones.push({ id, row, col: 0, width: INNER, height: lines.length - row, border: "arrows" });
    };

    put(t.project, theme.fg("text", theme.bold(trim(escapeLine(status.project), isFree, "end"))));
    // Short of height, its row goes to the profile: the top bar already says the folder.
    if (detail === "full") {
        put(t.path, theme.fg("text", trim(escapeLine(status.folder), isFree, "start")));
    }
    // With the shortcut of what it opens, on the right.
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
    // If it does not fit, the model is trimmed: the level is what changes often.
    const level = status.model === undefined ? undefined : status.level;
    const spot = isFree - (level ? SEPARATOR.length + level.length : 0);
    const model = trim(status.model === undefined ? t.noModel : escapeLine(status.model), spot, "end");
    put(
        t.model,
        theme.fg(status.model === undefined ? "dim" : "text", model) +
            (level ? theme.fg("dim", SEPARATOR) + theme.fg(LEVEL_COLOR[level], level) : ""),
    );
    const { name, source } = status.profile;
    // Where it comes from, if there is one and it fits.
    const origin = name === "none" || source === "none" ? "" : `${SEPARATOR}${t.sources[source]}`;
    const called = trim(t.profiles[name], isFree, "end");
    put(
        t.profile,
        theme.fg(name === "none" ? "dim" : "text", called) +
            (visibleWidth(called) + visibleWidth(origin) <= isFree ? theme.fg("dim", origin) : ""),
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

// "● docs ◐ sentry", in as many rows as needed. If not all fit in `LIST_ROWS`, the last one
// says how many are left.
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
            // The notice needs room: removes as many as needed from the last row.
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
