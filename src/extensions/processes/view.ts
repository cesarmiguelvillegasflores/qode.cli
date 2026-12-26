import type { Theme } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRepeat, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { PROCESSES_KEY } from "../../shared/shortcuts.ts";
import { formatTime } from "../../shared/format.ts";
import { frameLines, frameSide } from "../../shared/frame.ts";
import type { ProcessInfo } from "../../shared/processes.ts";
import { escapeLine, trim } from "../../shared/text.ts";
import { texts } from "./texts.ts";

export const VIEW_WIDTH = 78;

const MARGIN = 3;
// The border, some space, the title and more space.
const ROWS_ABOVE = 4;
// Space, the whole command, space, the buttons, space and the border.
const ROWS_BELOW = 6;

export type Order = "pause" | "resume" | "terminate";

export interface Options {
    processes: readonly ProcessInfo[];
    // The one that comes out chosen.
    initial?: number | undefined;
    // Returns why it could not.
    make: (shellCommand: Order, proc: ProcessInfo) => Promise<string | undefined>;
    theme: Theme;
    terminalRows: () => number;
    border: (text: string) => string;
    redraw: () => void;
    close: () => void;
}

interface Button {
    text: string;
    press: () => void;
    danger?: boolean;
}

// The background processes, to pause, resume or end them.
export class View implements Component {
    private readonly options: Options;
    private processes: readonly ProcessInfo[];
    // By their number: the list changes while one looks.
    private picked: number | undefined;
    private readonly ending = new Set<number>();
    // The one about to be ended, pending confirmation.
    private confirming: number | undefined;
    private notice = "";
    // For the mouse: the first visible row, how many there are and where each button ended up.
    private start = 0;
    private height = 1;
    private placedItems: { from: number; upTo: number; press: () => void }[] = [];

    constructor(options: Options) {
        this.options = options;
        this.processes = options.processes;
        this.picked = options.initial ?? this.processes[0]?.pid;
    }

    invalidate() {}

    /** The current list. If the chosen one is gone, the one that takes its place. */
    update(processes: readonly ProcessInfo[]) {
        const { index } = this;
        this.processes = processes;
        if (!processes.some(({ pid }) => pid === this.picked)) {
            this.picked = processes[Math.min(index, processes.length - 1)]?.pid;
            this.confirming = undefined;
        }
        this.options.redraw();
    }

    private get index() {
        return Math.max(0, this.processes.findIndex(({ pid }) => pid === this.picked));
    }

    private get current(): ProcessInfo | undefined {
        return this.processes[this.index];
    }

    handleInput(data: string) {
        const keys = getKeybindings();
        this.notice = "";
        if (matchesKey(data, PROCESSES_KEY)) {
            // Holding down the key that opened it does not close it.
            if (!isKeyRepeat(data)) {
                this.options.close();
            }
        } else if (keys.matches(data, "tui.select.cancel")) {
            if (this.confirming === undefined) {
                this.options.close();
            }
            this.confirming = undefined;
        } else if (keys.matches(data, "tui.select.up")) {
            this.move(-1);
        } else if (keys.matches(data, "tui.select.down")) {
            this.move(1);
        } else if (isKeyRepeat(data)) {
            return;
        } else if (matchesKey(data, "x") || matchesKey(data, "delete")) {
            this.terminate();
        } else if (this.confirming !== undefined) {
            // Enter resumes too: here it cannot mean yes.
            this.confirming = undefined;
        } else if (keys.matches(data, "tui.select.confirm") || matchesKey(data, "space")) {
            this.toggle();
        }
    }

    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (event.type === "wheel" && event.wheelDelta) {
            this.move(Math.sign(event.wheelDelta));
        } else if (event.type === "click" && event.button === "left") {
            const row = event.y - ROWS_ABOVE;
            if (row >= 0 && row < this.height) {
                this.choose(this.start + row);
            } else if (event.y === event.height - 3) {
                const x = event.x - frameSide(event.width) - MARGIN;
                this.placedItems.find(({ from, upTo }) => x >= from && x < upTo)?.press();
            }
        }
        return { handled: true };
    }

    private move(steps: number) {
        this.choose(this.index + steps);
    }

    private choose(index: number) {
        this.confirming = undefined;
        this.picked = this.processes[Math.max(0, Math.min(index, this.processes.length - 1))]?.pid;
    }

    private toggle() {
        const { current } = this;
        if (current && !this.ending.has(current.pid)) {
            void this.make(current.isPaused ? "resume" : "pause", current);
        }
    }

    // The first time it only asks.
    private terminate() {
        const { current } = this;
        if (!current || this.ending.has(current.pid)) {
            return;
        }
        if (this.confirming !== current.pid) {
            this.confirming = current.pid;
            return;
        }
        this.confirming = undefined;
        this.ending.add(current.pid);
        void this.make("terminate", current).finally(() => this.ending.delete(current.pid));
    }

    private async make(shellCommand: Order, proc: ProcessInfo) {
        this.notice = (await this.options.make(shellCommand, proc)) ?? "";
        this.options.redraw();
    }

    render(totalWidth: number) {
        const { theme, border, terminalRows } = this.options;
        const t = texts();
        const width = totalWidth - 2 * frameSide(totalWidth);
        const margin = " ".repeat(Math.min(MARGIN, Math.floor(width / 4)));
        const inner = Math.max(1, width - 2 * margin.length);
        const line = (left = "", right = "") => {
            const gap = inner - visibleWidth(left) - visibleWidth(right);
            return margin + left + " ".repeat(Math.max(0, gap)) + (gap < 0 ? "" : right) + margin;
        };

        const total = this.processes.length;
        this.height = Math.max(1, Math.min(total, terminalRows() - ROWS_ABOVE - ROWS_BELOW));
        this.start = Math.max(
            0,
            Math.min(this.index, Math.max(this.start, this.index - this.height + 1), total - this.height),
        );
        const visibleOnes = this.processes.slice(this.start, this.start + this.height);
        const { current } = this;
        return frameLines(
            [
                line(),
                line(theme.fg("accent", theme.bold(trim(t.title, inner, "end"))), theme.fg("muted", "esc")),
                line(),
                ...(total === 0
                    ? [line(theme.fg("muted", trim(t.noneLeft, inner, "end")))]
                    : visibleOnes.map((proc) => this.drawProcess(proc, width, margin))),
                line(),
                line(current && theme.fg("dim", trim(`PID ${current.pid} · ${escapeLine(current.command)}`, inner, "end"))),
                line(),
                line(this.drawFooter(inner)),
                line(),
            ],
            totalWidth,
            border,
        );
    }

    private drawProcess(proc: ProcessInfo, width: number, margin: string) {
        const { theme } = this.options;
        const t = texts();
        const picked = proc.pid === this.picked;
        const [sign, full] = this.ending.has(proc.pid)
            ? [theme.fg("error", "○"), theme.fg("error", t.ending)]
            : proc.isPaused
              ? [theme.fg("warning", "○"), theme.fg("warning", t.paused)]
              : [theme.fg("success", "●"), theme.fg("muted", t.underway(formatTime(Date.now() - proc.from)))];
        const inner = Math.max(1, width - 2 * margin.length);
        // On a very narrow terminal which one it is matters most.
        const status = visibleWidth(full) + 8 > inner ? "" : full;
        const spot = Math.max(1, inner - 2 - (status === "" ? 0 : visibleWidth(status) + 2));
        const command = trim(escapeLine(proc.command), spot, "end");
        const text = `${sign} ${theme.fg("text", picked ? theme.bold(command) : command)}`;
        const filler = " ".repeat(Math.max(0, inner - visibleWidth(text) - visibleWidth(status)));
        const row = text + filler + status;
        if (!picked || margin.length < 2) {
            return margin + row + margin;
        }
        // The mark and the background do not touch the border.
        const rest = margin.slice(2);
        return ` ${theme.bg("selectedBg", `${theme.fg("accent", "▌")}${rest}${row}${rest} `)} `;
    }

    private drawFooter(width: number) {
        const { theme } = this.options;
        const t = texts();
        this.placedItems = [];
        if (this.notice !== "") {
            return theme.fg("warning", trim(this.notice, width, "end"));
        }
        const { current } = this;
        const buttons: Button[] = [];
        if (current && this.confirming === current.pid) {
            buttons.push(
                { text: t.confirm, press: () => this.terminate(), danger: true },
                { text: t.no, press: () => (this.confirming = undefined) },
            );
        } else if (current && !this.ending.has(current.pid)) {
            buttons.push(
                { text: current.isPaused ? t.resume : t.pause, press: () => this.toggle() },
                { text: t.terminate, press: () => this.terminate() },
            );
        }
        let line = "";
        let busy = 0;
        for (const { text, press, danger } of buttons) {
            const button = ` ${text} `;
            const upTo = busy + visibleWidth(button);
            if (upTo > width) {
                break;
            }
            this.placedItems.push({ from: busy, upTo, press });
            line += `${theme.bg("selectedBg", theme.fg(danger ? "error" : "accent", theme.bold(button)))} `;
            busy = upTo + 1;
        }
        const help = this.confirming === undefined ? trim(t.help, Math.max(0, width - busy - 1), "end") : "";
        return line + (help === "" ? "" : `${busy > 0 ? " " : ""}${theme.fg("dim", help)}`);
    }
}
