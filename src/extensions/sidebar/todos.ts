import type { Theme } from "@earendil-works/pi-coding-agent";
import { wrapTextWithAnsi } from "@earendil-works/pi-tui";
import { completedCount, currentIndex } from "../../shared/tasks.ts";
import type { Task } from "../../shared/tasks.ts";
import { escapeLine } from "../../shared/text.ts";
import { INNER } from "./box.ts";
import type { Line } from "./box.ts";
import { texts } from "./texts.ts";

// Va en la esquina del panel.
export function totalCount(tasks: readonly Task[]) {
    return texts().counter(completedCount(tasks), tasks.length);
}

function drawTask({ title, status, note }: Task, theme: Theme): Line[] {
    const text = escapeLine(title);
    const [marker, painted] = {
        completed: [theme.fg("success", "✓"), theme.fg("dim", theme.strikethrough(text))],
        in_progress: [theme.fg("accent", "◐"), theme.fg("accent", text)],
        pending: [theme.fg("muted", "○"), theme.fg("text", text)],
    }[status] as [string, string];
    // De un paso hecho, la nota ya no hace falta.
    const withNote =
        note === undefined || status === "completed"
            ? painted
            : painted + theme.fg("muted", ` · ${escapeLine(note)}`);
    return wrapTextWithAnsi(withNote, INNER - 2).map((line, i) => `${i === 0 ? marker : " "} ${line}`);
}

/**
 * La lista en `alto` filas como mucho. Si no cabe, enseña el paso actual con
 * los que quepan alrededor, y cuántos hay antes y después.
 */
export function drawTodos(tasks: readonly Task[], height: number, theme: Theme): Line[] {
    const blocks = tasks.map((task) => drawTask(task, theme));
    const rows = (from: number, upTo: number) =>
        blocks.slice(from, upTo).reduce((total, block) => total + block.length, 0) +
        (from > 0 ? 1 : 0) +
        (upTo < blocks.length ? 1 : 0);
    if (rows(0, blocks.length) <= height) {
        return blocks.flat();
    }
    const index = currentIndex(tasks);
    const current = index < 0 ? tasks.length - 1 : index;
    let from = current;
    let upTo = current + 1;
    // Primero uno de antes, para ver de dónde viene; después, lo que falta.
    if (from > 0 && rows(from - 1, upTo) <= height) {
        from--;
    }
    while (upTo < blocks.length && rows(from, upTo + 1) <= height) {
        upTo++;
    }
    while (from > 0 && rows(from - 1, upTo) <= height) {
        from--;
    }
    const t = texts();
    return [
        ...(from > 0 ? [theme.fg("dim", t.before(from))] : []),
        ...blocks.slice(from, upTo).flat(),
        ...(upTo < blocks.length ? [theme.fg("dim", t.after(blocks.length - upTo))] : []),
        // Un paso con más líneas que el panel se corta.
    ].slice(0, Math.max(0, height));
}
