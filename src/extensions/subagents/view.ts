import type { AgentMessage } from "@earendil-works/pi-agent-core";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { getKeybindings, matchesKey, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { blockMinWidth, drawBlock } from "../../shared/agentBlock.ts";
import { titledBorder } from "../../shared/box.ts";
import { paintRgb } from "../../shared/null/icon.ts";
import type { AgentArt } from "../../shared/null/icon.ts";
import { agentRgb } from "../../shared/roles.ts";
import { factsOf, iconOf, isUnderway, nameOf, subagentTexts } from "../../shared/subagents.ts";
import type { Run } from "../../shared/subagents.ts";
import { escapeLine, trim } from "../../shared/text.ts";
import { texts } from "./texts.ts";
import { createTranscript } from "./transcript.ts";

export interface SessionRow {
    id: string;
    path: string;
    project: string;
    title: string;
    // How many subagents it had.
    count: number;
}

export interface ViewOptions {
    current: SessionRow;
    // This project's, from newest to oldest.
    sessions: () => Promise<SessionRow[]>;
    runs: (session: SessionRow) => Run[];
    // Without a run, the main agent's.
    messages: (session: SessionRow, run: Run | undefined) => readonly AgentMessage[];
    // The main agent's model and level, as far as it is known.
    main?: (session: SessionRow) => { model?: string | undefined; thinking?: string | undefined };
    // The report of a run whose conversation is not kept.
    report: (session: SessionRow, run: Run) => string | undefined;
    // Which one to show on opening.
    initial?: string | undefined;
    theme: Theme;
    art: AgentArt;
    now: () => number;
    terminalRows: () => number;
    border: (text: string) => string;
    redraw: () => void;
    close: () => void;
    open: (session: SessionRow) => void;
}

// A session's header, its main agent or one of its subagents.
export interface Item {
    key: string;
    kind: "session" | "main" | "run";
    session: SessionRow;
    run?: Run;
    // How far in the tree it is.
    depth: number;
}

// Between two frames of null's poses.
const FRAME = 120;
const PAGE = 10;
const WHEEL = 3;
const LIST = { share: 0.34, most: 50 };
// With fewer columns there is only room for the conversation.
const MIN_TWO_COLUMNS = 72;

interface Button {
    text: string;
    press: () => void;
    from: number;
    upTo: number;
}

// The session's agents on the left and what the chosen one does on the right.
export class View implements Component {
    private readonly options: ViewOptions;
    private readonly transcript = createTranscript();
    private allSessions: SessionRow[] | undefined;
    private isAll = false;
    private picked: string;
    private readonly unfolded = new Set<string>();
    private following = true;
    private scroll = 0;
    private listStart = 0;
    private clock: ReturnType<typeof setInterval> | undefined;
    // From the last drawing, for the keyboard and the mouse.
    private items: Item[] = [];
    private rows: (string | undefined)[] = [];
    private listWidth = 0;
    private bodyHeight = 1;
    private total = 0;
    private buttons: Button[] = [];

    constructor(options: ViewOptions) {
        this.options = options;
        this.unfolded.add(options.current.id);
        const runs = options.runs(options.current);
        const initial = options.initial ?? runs.findLast(isUnderway)?.id ?? runs.at(-1)?.id;
        this.picked = initial ?? `main:${options.current.id}`;
        this.clock = setInterval(() => {
            if (this.items.some(({ run }) => run && isUnderway(run))) {
                options.redraw();
            }
        }, FRAME);
        this.clock.unref();
    }

    dispose() {
        clearInterval(this.clock);
    }

    invalidate() {}

    // This session's agents; with all of the project's, a tree of sessions and their agents.
    private list(): Item[] {
        const { current, runs } = this.options;
        const agentsOf = (session: SessionRow, depth: number): Item[] => [
            { key: `main:${session.id}`, kind: "main", session, depth },
            ...runs(session).map((run): Item => ({ key: run.id, kind: "run", session, run, depth: depth + 1 })),
        ];
        if (!this.isAll) {
            return agentsOf(current, 0);
        }
        const others = (this.allSessions ?? []).filter(({ id }) => id !== current.id);
        return [current, ...others].flatMap((session): Item[] => [
            { key: `session:${session.id}`, kind: "session", session, depth: 0 },
            ...(this.unfolded.has(session.id) ? agentsOf(session, 1) : []),
        ]);
    }

    private get chosen() {
        return this.items.find(({ key }) => key === this.picked) ?? this.items[0];
    }

    private choose(index: number) {
        const item = this.items[Math.max(0, Math.min(index, this.items.length - 1))];
        if (item) {
            this.picked = item.key;
            this.following = true;
            this.options.redraw();
        }
    }

    private move(steps: number) {
        this.choose(this.items.findIndex(({ key }) => key === this.chosen?.key) + steps);
    }

    private scrollBy(lines: number) {
        const last = Math.max(0, this.total - this.bodyHeight);
        const from = this.following ? last : this.scroll;
        this.scroll = Math.max(0, Math.min(from + lines, last));
        // Reaching the end follows it again.
        this.following = this.scroll >= last;
        this.options.redraw();
    }

    private follow() {
        this.following = !this.following;
        this.scroll = Math.max(0, this.total - this.bodyHeight);
        this.options.redraw();
    }

    private toggleScope() {
        this.isAll = !this.isAll;
        if (this.isAll && !this.allSessions) {
            void this.options
                .sessions()
                .catch(() => [])
                .then((sessions) => {
                    this.allSessions = sessions;
                    this.options.redraw();
                });
        }
        this.options.redraw();
    }

    private unfold(item: Item | undefined) {
        if (item?.kind !== "session") {
            return;
        }
        if (!this.unfolded.delete(item.session.id)) {
            this.unfolded.add(item.session.id);
        }
        this.options.redraw();
    }

    // Only another session can be opened: this one is already.
    private get canOpen() {
        const item = this.chosen;
        const isSession = item?.kind === "session" || item?.kind === "main";
        return isSession && item.session.id !== this.options.current.id;
    }

    private openChosen() {
        const { chosen } = this;
        if (chosen && this.canOpen) {
            this.options.close();
            this.options.open(chosen.session);
        }
    }

    handleInput(data: string) {
        const keys = getKeybindings();
        if (keys.matches(data, "tui.select.cancel") || matchesKey(data, "q")) {
            this.options.close();
        } else if (keys.matches(data, "tui.select.up") || matchesKey(data, "k")) {
            this.move(-1);
        } else if (keys.matches(data, "tui.select.down") || matchesKey(data, "j")) {
            this.move(1);
        } else if (matchesKey(data, "pageUp")) {
            this.scrollBy(-PAGE);
        } else if (matchesKey(data, "pageDown")) {
            this.scrollBy(PAGE);
        } else if (matchesKey(data, "home")) {
            this.scrollBy(-Infinity);
        } else if (matchesKey(data, "end")) {
            this.scrollBy(Infinity);
        } else if (matchesKey(data, "f")) {
            this.follow();
        } else if (matchesKey(data, "a")) {
            this.toggleScope();
        } else if (matchesKey(data, "o")) {
            this.openChosen();
        } else if (keys.matches(data, "tui.select.confirm") || matchesKey(data, "space")) {
            this.unfold(this.chosen);
        }
    }

    handleMouse(event: TuiMouseEvent): TuiMouseEventResult {
        const inList = event.x <= this.listWidth + 2;
        if (event.type === "wheel" && event.wheelDelta) {
            if (inList) {
                this.move(Math.sign(event.wheelDelta));
            } else {
                this.scrollBy(Math.sign(event.wheelDelta) * WHEEL);
            }
        } else if (event.type === "click" && event.button === "left") {
            const row = event.y - 1;
            if (event.y === 0 && event.x >= event.width - 6) {
                this.options.close();
            } else if (row >= 0 && row < this.bodyHeight && inList) {
                const index = this.items.findIndex(({ key }) => key === this.rows[row]);
                if (index >= 0) {
                    this.choose(index);
                    this.unfold(this.items[index]);
                }
            } else if (event.y === event.height - 2) {
                const x = event.x - 2;
                this.buttons.find(({ from, upTo }) => x >= from && x < upTo)?.press();
            }
        }
        return { handled: true };
    }

    render(width: number): string[] {
        const { border } = this.options;
        const height = Math.max(6, this.options.terminalRows());
        this.items = this.list();
        this.bodyHeight = height - 3;
        this.listWidth =
            width < MIN_TWO_COLUMNS
                ? 0
                : Math.max(blockMinWidth(this.options.art), Math.min(LIST.most, Math.floor(width * LIST.share)));
        const inner = width - 4;
        const separator = this.listWidth > 0 ? 3 : 0;
        const paneWidth = inner - this.listWidth - separator;
        const left = this.listWidth > 0 ? this.drawList() : [];
        const right = this.drawPane(paneWidth);
        const row = (text: string) => `${border("│")} ${fill(text, inner)} ${border("│")}`;
        const body = Array.from({ length: this.bodyHeight }, (_, i) => {
            const list = this.listWidth > 0 ? `${fill(left[i] ?? "", this.listWidth)} ${border("│")} ` : "";
            return row(list + (right[i] ?? ""));
        });
        return [
            this.drawTitle(width),
            ...body,
            row(this.drawButtons(inner)),
            border(`╰${"─".repeat(width - 2)}╯`),
        ];
    }

    private drawTitle(width: number) {
        const { theme, border, runs, current } = this.options;
        const t = texts();
        const own = this.isAll ? this.items.flatMap(({ run }) => run ?? []) : runs(current);
        const underway = own.filter(isUnderway).length;
        const title = [
            theme.fg("accent", theme.bold(t.title)),
            theme.fg("muted", this.isAll ? t.allSessions : t.thisSession),
            theme.fg(underway > 0 ? "accent" : "muted", t.active(underway)),
            theme.fg("muted", t.finished(own.length - underway)),
        ].join(theme.fg("dim", " · "));
        return titledBorder(theme, border, width, title, theme.fg("muted", "×"));
    }

    // A line of the tree that is not a subagent.
    private drawRow(item: Item, room: number): string {
        const { theme } = this.options;
        const t = texts();
        const { session } = item;
        if (item.kind === "main") {
            return theme.fg("text", `◆ ${t.yourAgent}`);
        }
        const count = session.count > 0 ? t.subagents(session.count) : "";
        const most = Math.max(1, room - (count ? visibleWidth(count) + 1 : 0));
        const name = escapeLine(session.title || t.newSession);
        const text = theme.fg("text", theme.bold(trim(`${this.unfolded.has(session.id) ? "▾" : "▸"} ${name}`, most, "end")));
        return count ? `${text} ${theme.fg("dim", count)}` : text;
    }

    // Each item with its lines; the chosen one stays in view.
    private drawList(): string[] {
        const { theme, art, now } = this.options;
        const t = texts();
        const runs = this.items.filter(({ kind }) => kind === "run").length;
        // All with their null, or only those at work, if they do not fit.
        // Its rows, the one of its model and a free one.
        const allFit = runs * (art.rows + 2) + (this.items.length - runs) <= this.bodyHeight;
        const lines: { key: string; text: string }[] = [];
        let pickedFrom = 0;
        let pickedUpTo = 0;
        for (const item of this.items) {
            const isPicked = item.key === this.chosen?.key;
            const indent = "  ".repeat(item.depth);
            const mark = isPicked ? theme.fg("accent", "▸ ") : "  ";
            const room = Math.max(1, this.listWidth - 2 - indent.length);
            const add = (text: string) => lines.push({ key: item.key, text });
            const from = lines.length;
            const { run } = item;
            if (!run) {
                add(mark + indent + this.drawRow(item, room));
            } else if (allFit || isUnderway(run)) {
                const block = drawBlock(run, room, { theme, art, now: now(), detail: true });
                block.forEach((line, i) => add((i === 0 ? mark : "  ") + indent + line));
                // A free row between two subagents.
                add("");
            } else {
                const [icon, color] = iconOf(run);
                const name = paintRgb(theme, agentRgb(run.agent, theme), nameOf(run));
                const title = trim(escapeLine(run.title), Math.max(1, room - visibleWidth(name) - 3), "end");
                add(`${mark}${indent}${theme.fg(color, icon)} ${name} ${theme.fg("muted", title)}`);
            }
            if (isPicked) {
                pickedFrom = from;
                pickedUpTo = lines.length;
            }
        }
        if (this.isAll && !this.allSessions) {
            lines.push({ key: "", text: theme.fg("dim", t.reading) });
        }
        if (pickedFrom < this.listStart) {
            this.listStart = pickedFrom;
        } else if (pickedUpTo > this.listStart + this.bodyHeight) {
            this.listStart = pickedUpTo - this.bodyHeight;
        }
        this.listStart = Math.max(0, Math.min(this.listStart, lines.length - this.bodyHeight));
        const visible = lines.slice(this.listStart, this.listStart + this.bodyHeight);
        this.rows = visible.map(({ key }) => key);
        return visible.map(({ text }) => text);
    }

    // The heading of the chosen one and its conversation below.
    private drawPane(width: number): string[] {
        const { theme, now, messages, report } = this.options;
        const t = texts();
        const item = this.chosen;
        if (!item) {
            return [];
        }
        const { run, session } = item;
        const dot = theme.fg("dim", " · ");
        const header = run
            ? [
                  paintRgb(theme, agentRgb(run.agent, theme), theme.bold(nameOf(run))),
                  theme.fg("text", subagentTexts()[run.status === "running" ? "running" : run.status]),
                  ...factsOf(run, now()).map((fact) => theme.fg("muted", fact)),
              ].join(dot)
            : [
                  theme.fg("accent", theme.bold(item.kind === "main" ? t.yourAgent : t.session)),
                  theme.fg("muted", escapeLine(`${session.project} · ${session.title || t.newSession}`)),
              ].join(dot);
        const hasConversation = item.kind === "main" || item.kind === "run";
        const conversation = hasConversation ? messages(session, run) : [];
        const isLive = run ? isUnderway(run) : session.id === this.options.current.id;
        let lines = this.transcript(conversation, width, theme, isLive);
        if (lines.length === 0 && hasConversation) {
            const kept = run && report(session, run);
            const nothing = item.kind === "main" && this.items.length === 1 ? t.noSubagents : t.nothingToShow;
            lines = kept
                ? this.transcript([{ role: "assistant", content: [{ type: "text", text: kept }] } as AgentMessage], width, theme, true)
                : ["", theme.fg("dim", trim(nothing, width, "end"))];
        }
        // On its own row, so that a narrow screen does not cut it off.
        const thinker = run ?? (item.kind === "main" ? this.options.main?.(session) : undefined);
        const settings = thinker
            ? [theme.fg("muted", t.thinker(escapeLine(thinker.model ?? "—"), thinker.thinking))]
            : [];
        const heading = [header, ...settings];
        const room = this.bodyHeight - heading.length;
        this.total = lines.length + heading.length;
        const start = this.following ? Math.max(0, lines.length - room) : Math.min(this.scroll, Math.max(0, lines.length - room));
        return [...heading, ...lines.slice(start, start + room)].map((line) =>
            visibleWidth(line) > width ? truncateToWidth(line, width) : line,
        );
    }

    private drawButtons(width: number) {
        const { theme } = this.options;
        const { keys, following } = texts();
        const all: [string, () => void, boolean?][] = [
            [keys.move, () => this.move(1)],
            [keys.scroll, () => this.scrollBy(PAGE)],
            [this.following ? `f ${following}` : keys.follow, () => this.follow(), this.following],
            [this.isAll ? keys.current : keys.all, () => this.toggleScope()],
            ...(this.canOpen ? ([[keys.open, () => this.openChosen()]] as [string, () => void][]) : []),
            ...(this.chosen?.kind === "session" ? ([[keys.unfold, () => this.unfold(this.chosen)]] as [string, () => void][]) : []),
            [keys.close, () => this.options.close()],
        ];
        this.buttons = [];
        let line = "";
        let used = 0;
        for (const [text, press, isOn] of all) {
            const gap = used === 0 ? 0 : 3;
            if (used + gap + visibleWidth(text) > width) {
                continue;
            }
            this.buttons.push({ text, press, from: used + gap, upTo: used + gap + visibleWidth(text) });
            line += " ".repeat(gap) + theme.fg(isOn ? "accent" : "muted", text);
            used += gap + visibleWidth(text);
        }
        return line;
    }
}

// Fills a painted line up to `width`, or cuts it.
function fill(line: string, width: number) {
    const length = visibleWidth(line);
    return length > width ? truncateToWidth(line, width) : line + " ".repeat(width - length);
}
