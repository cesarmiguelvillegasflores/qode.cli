import { visibleWidth } from "@earendil-works/pi-tui";
import type { Role } from "../../shared/roles.ts";
import { trim } from "../../shared/text.ts";
import { LOGO } from "./logo.ts";
import { PET_WIDTH, PET } from "../../shared/pet.ts";
import type { Zone } from "../../shared/zones.ts";

export interface Shortcut {
    // Points at it in the zones: the action shown changes with the language.
    id: string;
    key: string;
    action: string;
}

// A row of the summary's left column: the version, the folder…
export interface Datum {
    label: string;
    value: string;
    // Where the value is trimmed if it does not fit: a path, from the start.
    trimming?: "start" | "end";
    // With the data color, not that of the other values.
    highlighted?: boolean;
}

// How the mascot is drawn: "no-mascot" leaves its gap (while it travels to the chat) and
// "logo-only" centers "qode.cli" alone (when it is already there).
export type CardStatus = "complete" | "no-mascot" | "logo-only";

// The line that invites to start, with the key highlighted.
export interface Invitation {
    before: string;
    key: string;
    after: string;
}

export interface Data {
    version: string;
    // The summary's left column; the shortcuts go in the right one.
    info: Datum[];
    shortcuts: Shortcut[];
    mascot?: CardStatus;
    // Only on the cover; afterwards its place stays empty, so the card does not move.
    invitation?: Invitation;
}

type Color = "accent" | "muted" | Exclude<Role, "cost">;
export type Paint = (color: Color, text: string) => string;

// The mascot to the left of the logo.
const SEPARATION = 4;
const ART = gather(PET, LOGO, SEPARATION);
// The same layout with the mascot's gap.
const ART_WITHOUT_MASCOT = gather(
    PET.map((line) => " ".repeat(visibleWidth(line))),
    LOGO,
    SEPARATION,
);

// The line between the drawing and the summary, the one before the invitation and its own, and
// a line of space above and another below: pi leaves an empty one over the editor. The
// summary's rows are added.
const FIXED_LINES = 5;

// Spaces after the longest label, after the longest key and between the two columns of the
// summary.
const AFTER_LABEL = 2;
const AFTER_KEY = 3;
const BETWEEN_COLUMNS = 6;

function widthOf(lines: string[]) {
    return Math.max(0, ...lines.map(visibleWidth));
}

// Puts one block beside the other, centered vertically on each other.
function gather(left: string[], right: string[], separation: number) {
    const height = Math.max(left.length, right.length);
    const leftWidth = widthOf(left);
    const rightWidth = widthOf(right);
    const row = (block: string[], i: number) =>
        block[i - Math.floor((height - block.length) / 2)] ?? "";
    return Array.from({ length: height }, (_, i) => {
        const a = row(left, i);
        const b = row(right, i);
        return (
            a +
            " ".repeat(leftWidth - visibleWidth(a) + separation) +
            b +
            " ".repeat(rightWidth - visibleWidth(b))
        );
    });
}

function rowsOf(data: Data) {
    return Math.max(data.info.length, data.shortcuts.length);
}

// The summary in two columns: on the left each datum with its label and on the right each
// shortcut with its key. All rows measure the same, so they stay aligned when centered, and
// never more than `width`: values are trimmed, and if even so it does not fit, the shortcuts
// are removed. `zones` gives the row and column of the data and of each shortcut inside the
// block.
function summary(data: Data, width: number, paint: Paint) {
    const labelWidth = widthOf(data.info.map(({ label }) => label)) + AFTER_LABEL;
    const keyWidth = widthOf(data.shortcuts.map(({ key }) => key)) + AFTER_KEY;
    const shortcutsWidth = widthOf(data.shortcuts.map(({ action }) => action)) + keyWidth;
    const withShortcuts =
        data.shortcuts.length > 0 && labelWidth + 1 + BETWEEN_COLUMNS + shortcutsWidth <= width;
    const right = withShortcuts ? BETWEEN_COLUMNS + shortcutsWidth : 0;

    const spot = Math.max(0, width - labelWidth - right);
    const values = data.info.map(({ value, trimming }) => trim(value, spot, trimming ?? "end"));
    // The card is only drawn with room for the drawing, wider than the labels.
    const left = labelWidth + widthOf(values);

    const lines: string[] = [];
    const paintedOnes: string[] = [];
    // The data on the left, together: the welcome explains them at once.
    const zones: Zone[] = [
        { id: "data", row: 0, col: 0, width: left, height: data.info.length },
    ];
    for (let i = 0; i < rowsOf(data); i++) {
        const datum = data.info[i];
        let line = "";
        let paintedOne = "";
        if (datum) {
            const gap = " ".repeat(labelWidth - visibleWidth(datum.label));
            line = datum.label + gap + values[i];
            paintedOne =
                paint("label", datum.label) +
                gap +
                paint(datum.highlighted ? "datum" : "value", values[i]!);
        }
        const filler = " ".repeat(left - visibleWidth(line));
        line += filler;
        paintedOne += filler;

        const shortcut = data.shortcuts[i];
        if (withShortcuts) {
            const separation = " ".repeat(BETWEEN_COLUMNS);
            const gap = shortcut ? " ".repeat(keyWidth - visibleWidth(shortcut.key)) : "";
            const text = shortcut ? shortcut.key + gap + shortcut.action : "";
            const rest = " ".repeat(shortcutsWidth - visibleWidth(text));
            if (shortcut) {
                zones.push({
                    id: `shortcut:${shortcut.id}`,
                    row: i,
                    col: left + BETWEEN_COLUMNS,
                    width: visibleWidth(text),
                    height: 1,
                });
            }
            line += separation + text + rest;
            paintedOne +=
                separation +
                (shortcut ? paint("accent", shortcut.key) + gap + paint("value", shortcut.action) : "") +
                rest;
        }
        lines.push(line);
        paintedOnes.push(paintedOne);
    }
    return { lines, paintedOnes, zones };
}

function centeredMargin(text: string, width: number) {
    return Math.floor((width - visibleWidth(text)) / 2);
}

function center(text: string, width: number) {
    const left = centeredMargin(text, width);
    const right = width - visibleWidth(text) - left;
    return " ".repeat(left) + text + " ".repeat(right);
}

// The invitation centered; if it does not fit, trimmed and without highlight.
function invite({ before, key, after }: Invitation, width: number, paint: Paint) {
    const text = before + key + after;
    return visibleWidth(text) > width
        ? paint("muted", trim(text, width, "end"))
        : center(paint("muted", before) + paint("accent", key) + paint("muted", after), width);
}

// Centered horizontally and vertically. Pi fails if a line exceeds the terminal's width.
// `height` are the free lines between the top bar and the editor: the result does not exceed
// them and leaves half of the spare ones above. The zones (the mascot, the logo, the summary,
// its data and each shortcut) have the row within those lines, and do not depend on whether the
// mascot is there: whether it fits is always decided with the complete card.
function compose(data: Data, width: number, height: number, paint: Paint) {
    if (widthOf(ART) > width || ART.length + FIXED_LINES + rowsOf(data) > height) {
        const content = [
            center(
                paint("logo", trim(`qode.cli v${data.version}`, width, "end")),
                width,
            ),
            ...(data.invitation && height >= 4 ? ["", invite(data.invitation, width, paint)] : []),
        ];
        return { lines: withPadding(content, height), zones: [] };
    }

    const { lines, paintedOnes, zones: parts } = summary(data, width, paint);
    const status = data.mascot ?? "complete";
    // All lines of each drawing measure the same: centering them does not misalign them. All
    // three are equally tall, so the footer does not move.
    const art =
        status === "complete" ? ART : status === "no-mascot" ? ART_WITHOUT_MASCOT : LOGO;
    const content = [
        ...art.map((l) => center(paint("logo", l), width)),
        "",
        ...paintedOnes.map((paintedOne) => center(paintedOne, width)),
        "",
        data.invitation ? invite(data.invitation, width, paint) : "",
    ];
    const up = topPadding(content, height);
    const summaryLeft = centeredMargin(lines[0] ?? "", width);
    const summaryRow = up + ART.length + 1;
    const zones: Zone[] = [
        // Where the mascot is in the complete card: where it comes from.
        {
            id: "mascot",
            row: up + Math.floor((ART.length - PET.length) / 2),
            col: centeredMargin(ART[0] ?? "", width),
            width: PET_WIDTH,
            height: PET.length,
        },
        // Where "qode.cli" ends up alone and centered.
        {
            id: "logo",
            row: up + Math.floor((ART.length - LOGO.length) / 2),
            col: centeredMargin(LOGO[0] ?? "", width),
            width: widthOf(LOGO),
            height: LOGO.length,
        },
        // The whole summary: the welcome puts the mascot below, without covering it.
        {
            id: "summary",
            row: summaryRow,
            col: summaryLeft,
            width: widthOf(lines),
            height: lines.length,
        },
        ...parts.map((zone) => ({
            ...zone,
            row: zone.row + summaryRow,
            col: zone.col + summaryLeft,
        })),
    ];
    return { lines: withPadding(content, height), zones };
}

function topPadding(content: string[], height: number) {
    return Math.max(0, Math.floor((height - content.length) / 2));
}

function withPadding(content: string[], height: number) {
    return [...Array<string>(topPadding(content, height)).fill(""), ...content];
}

export function drawCard(
    data: Data,
    width: number,
    height: number,
    paint: Paint,
) {
    return compose(data, width, height, paint).lines;
}

export function cardZones(data: Data, width: number, height: number) {
    return compose(data, width, height, (_color, text) => text).zones;
}
