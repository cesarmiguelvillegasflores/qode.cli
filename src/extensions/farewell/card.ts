import { visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import { formatCost, formatTime, formatTokens } from "../../shared/format.ts";
import { PET_WIDTH, PET } from "../../shared/pet.ts";
import { escapeLine, trim } from "../../shared/text.ts";
import type { Activity } from "./data.ts";
import { texts } from "./texts.ts";

export interface Summary extends Activity {
    // How long qode.cli was open, in milliseconds.
    duration: number;
    model?: string | undefined;
    folder: string;
    branch?: string | undefined;
    // Without it, the session was not saved.
    command?: string | undefined;
}

export type Paint = (color: "logo" | "label" | "value", text: string) => string;

const SEPARATION = 4;
const AFTER_LABEL = 2;
const DOT = " · ";
// With less room to the right of null, the data goes below.
const MIN_BESIDE = 42;
// With less room for the folder, the whole row is trimmed.
const MIN_FOLDER = 8;

interface Row {
    label: string;
    // The value, unpainted, in the columns there are.
    value: (spot: number) => string;
}

const atEnd = (text: string) => (spot: number) => trim(text, spot, "end");

// Of a path the end matters, and the branch is kept whole while it fits.
function folderAndBranch(folder: string, branch: string | undefined) {
    const path = escapeLine(folder);
    const rest = branch === undefined ? "" : DOT + escapeLine(branch);
    return (spot: number) => {
        const forPath = spot - visibleWidth(rest);
        return forPath < Math.min(MIN_FOLDER, visibleWidth(path))
            ? trim(path + rest, spot, "end")
            : trim(path, forPath, "start") + rest;
    };
}

function rowsOf(summary: Summary): Row[] {
    const t = texts();
    const { title, duration, messages, tools, model, consumption, folder, branch } = summary;
    const tokens = `↑${formatTokens(consumption.entry)} ↓${formatTokens(consumption.output)}`;
    return [
        ...(title ? [{ label: t.session, value: atEnd(escapeLine(title)) }] : []),
        { label: t.duration, value: atEnd(formatTime(duration)) },
        {
            label: t.activity,
            value: atEnd(t.messages(messages) + DOT + t.tools(tools)),
        },
        ...(model
            ? [
                  {
                      label: t.model,
                      value: atEnd(
                          [escapeLine(model), formatCost(consumption.cost), tokens].join(DOT),
                      ),
                  },
              ]
            : []),
        { label: t.folder, value: folderAndBranch(folder, branch) },
    ];
}

function nullText(summary: Summary | undefined, width: number, paint: Paint) {
    const thanks = wrapTextWithAnsi(texts().thanks, width).map((l) => paint("logo", l));
    if (!summary) {
        return thanks;
    }
    const rows = rowsOf(summary);
    const labelWidth =
        Math.max(...rows.map(({ label }) => visibleWidth(label))) + AFTER_LABEL;
    const data = rows.map(({ label, value }) => {
        const text = value(Math.max(0, width - labelWidth));
        const gap = " ".repeat(labelWidth - visibleWidth(label));
        return paint("label", label) + gap + paint("value", text);
    });
    return [...thanks, "", ...data];
}

/**
 * null with the goodbye and the session's data to its right, centered on each other, or below
 * if the terminal is narrow. Without a summary, only the goodbye. The command to resume it goes
 * apart, alone on its line and untrimmed, to copy it with a triple click. If it exceeds
 * `width`, the terminal wraps it: pi no longer draws.
 */
export function drawFarewell(summary: Summary | undefined, width: number, paint: Paint) {
    const mascot = PET.map((line) => paint("logo", line));
    const beside = width - PET_WIDTH - SEPARATION;
    let lines: string[];
    if (beside >= MIN_BESIDE) {
        const text = nullText(summary, beside, paint);
        const height = Math.max(mascot.length, text.length);
        const lineOf = (block: string[], i: number) =>
            block[i - Math.floor((height - block.length) / 2)] ?? "";
        lines = Array.from({ length: height }, (_, i) => {
            const right = lineOf(text, i);
            const left = lineOf(mascot, i) || " ".repeat(PET_WIDTH);
            return right ? left + " ".repeat(SEPARATION) + right : left;
        });
    } else {
        lines = [
            ...(width >= PET_WIDTH ? [...mascot, ""] : []),
            ...nullText(summary, Math.max(1, width), paint),
        ];
    }
    const command = summary?.command
        ? ["", paint("label", texts().resumeSession), summary.command]
        : [];
    return ["", ...lines, ...command, ""];
}
