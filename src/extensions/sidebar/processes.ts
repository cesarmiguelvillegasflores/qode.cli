import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { formatTime } from "../../shared/format.ts";
import type { ProcessInfo } from "../../shared/processes.ts";
import { escapeLine, trim } from "../../shared/text.ts";
import { INNER } from "./box.ts";
import type { Line } from "./box.ts";
import { onBothSides } from "./list.ts";
import { texts } from "./texts.ts";

/** Each process and how long it has been running, in `height` rows at most. */
export function drawProcesses(processes: readonly ProcessInfo[], height: number, theme: Theme): Line[] {
    const lines = processes.map(({ command, from, isPaused }) => {
        const time = isPaused ? texts().paused : formatTime(Date.now() - from);
        const visible = trim(escapeLine(command), INNER - 2 - visibleWidth(time) - 2, "end");
        return onBothSides(`${isPaused ? theme.fg("warning", "○") : theme.fg("success", "●")} ${theme.fg("text", visible)}`, theme.fg("muted", time));
    });
    // With a single row, the panel's corner says how many there are.
    if (lines.length <= height || height < 2) {
        return lines.slice(0, Math.max(0, height));
    }
    const fitting = height - 1;
    return [...lines.slice(0, fitting), theme.fg("dim", texts().after(lines.length - fitting))];
}
