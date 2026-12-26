import { visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import { formatCost, formatTime, formatTokens } from "../../shared/format.ts";
import { PET_WIDTH, PET } from "../../shared/pet.ts";
import { escapeLine, trim } from "../../shared/text.ts";
import type { Activity } from "./data.ts";
import { texts } from "./texts.ts";

export interface Summary extends Activity {
    // Lo que estuvo abierto qode.cli, en milisegundos.
    duration: number;
    model?: string | undefined;
    folder: string;
    branch?: string | undefined;
    // Sin él, la sesión no se guardó.
    command?: string | undefined;
}

export type Paint = (color: "logo" | "label" | "value", text: string) => string;

const SEPARATION = 4;
const AFTER_LABEL = 2;
const DOT = " · ";
// Con menos sitio a la derecha de null, los datos van debajo.
const MIN_BESIDE = 42;
// Con menos sitio para la carpeta, se recorta la fila entera.
const MIN_FOLDER = 8;

interface Row {
    label: string;
    // El valor, sin pintar, en las columnas que hay.
    value: (spot: number) => string;
}

const atEnd = (text: string) => (spot: number) => trim(text, spot, "end");

// De una ruta importa el final, y la rama se conserva entera mientras quepa.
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
 * null con la despedida y los datos de la sesión a su derecha, centrados entre
 * sí, o debajo si la terminal es estrecha. Sin resumen, solo la despedida. El
 * comando para retomarla va aparte, solo en su línea y sin recortar, para
 * copiarlo con un triple clic. Si supera `ancho`, la terminal lo parte: Pi ya
 * no dibuja.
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
