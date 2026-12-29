import type { Theme } from "@earendil-works/pi-coding-agent";
import { Input, fuzzyFilter, getKeybindings, matchesKey, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, Focusable, KeyId, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { titledBorder } from "./box.ts";
import { createRows, scroll } from "./rows.ts";
import type { Item, Row } from "./rows.ts";
import { trim } from "./text.ts";

// The two borders and the help.
const FIXED_ROWS = 3;
// The search and the gap under it.
const ABOVE_LIST = 2;
// With fewer columns the list and the content take turns.
const COLUMNS_FOR_TWO = 80;
const PART_OF_LIST = 0.3;
const MIN_LIST = 28;
const MAX_LIST = 46;
const SEPARATOR = " │ ";
const WHEEL = 3;

export interface BrowserItem extends Item {
    id: string;
}

// The screens that share this one's place, named in its border.
export interface Tabs {
    labels: readonly string[];
    current: number;
    // Tab, Shift+Tab or a click on a name. Tab then no longer goes to the content.
    choose: (index: number) => void;
}

// "╭─ ■ ", before the first name.
const BEFORE_TITLE = 5;
const BETWEEN_TABS = 3;

export interface BrowserOptions<T extends BrowserItem> {
    title: string;
    tabs?: Tabs | undefined;
    items: T[];
    // The right side of an item: painted lines of at most `width` columns.
    content: (item: T, width: number) => readonly string[];
    // Told on every drawing whose content is on screen. To draw it again: invalidate().
    shows?: ((item: T) => void) | undefined;
    // The item chosen on opening, and whether its content has the keyboard.
    picked?: string | undefined;
    reading?: boolean | undefined;
    // Where its content starts, the first time it is drawn.
    startLine?: ((lines: readonly string[]) => number) | undefined;
    // Enter or a click on an item. Without it, they go to its content.
    choose?: (item: T) => void;
    texts: { find: string; noResults: string; list: string; reading: string };
    // What just happened, in the help's place until the next key.
    note?: string | undefined;
    // The keys that open the screen, which also close it.
    closeKeys: readonly KeyId[];
    theme: Theme;
    terminalRows: () => number;
    border: (text: string) => string;
    redraw: () => void;
    close: () => void;
}

// A full screen with a searchable list by groups on the left and, on the right, what the chosen
// one holds. Shared by the documentation and the add-ons screens.
export class Browser<T extends BrowserItem> implements Component, Focusable {
    private readonly options: BrowserOptions<T>;
    private readonly search: Input;
    private all: T[];
    private items: T[];
    private rows: Row<T>[];
    private picked: number;
    private start = 0;
    private from = 0;
    private reading: boolean;
    private startLine: BrowserOptions<T>["startLine"];
    private note: string | undefined;
    private focusedOne = false;
    private readonly drawn = new Map<string, readonly string[]>();
    // From the last drawing, for the keyboard and the mouse.
    private height = 1;
    private total = 0;
    private listWidth = 0;
    private isWide = true;

    constructor(options: BrowserOptions<T>) {
        this.options = options;
        this.search = new Input({
            prompt: "",
            placeholder: options.texts.find,
            placeholderStyle: (text) => options.theme.fg("muted", text),
        });
        this.all = options.items;
        this.items = options.items;
        this.rows = createRows(this.items, true);
        this.picked = Math.max(0, this.items.findIndex(({ id }) => id === options.picked));
        this.reading = options.reading ?? false;
        this.startLine = options.startLine;
        this.note = options.note;
    }

    get focused() {
        return this.focusedOne;
    }

    // The cursor is drawn in the search.
    set focused(value: boolean) {
        this.focusedOne = value;
        this.search.focused = value && !this.reading;
    }

    get chosen(): T | undefined {
        return this.items[this.picked];
    }

    invalidate() {
        this.drawn.clear();
    }

    // Other items, when more arrive while it is open: the chosen one stays chosen.
    replace(items: T[]) {
        this.all = items;
        this.drawn.clear();
        this.filter();
    }

    private read(value: boolean) {
        this.reading = value;
        this.focused = this.focusedOne;
        this.options.redraw();
    }

    private choose(index: number) {
        const next = Math.max(0, Math.min(index, this.items.length - 1));
        if (next !== this.picked) {
            this.picked = next;
            this.from = 0;
            this.startLine = undefined;
        }
        this.options.redraw();
    }

    private move(rows: number) {
        this.from = Math.max(0, Math.min(this.from + rows, this.total - this.height));
        this.options.redraw();
    }

    private use() {
        const item = this.chosen;
        if (!item) {
            return;
        }
        if (this.options.choose) {
            this.options.choose(item);
        } else {
            this.read(true);
        }
    }

    private filter() {
        const text = this.search.getValue().trim();
        const before = this.chosen?.id;
        this.items =
            text === ""
                ? this.all
                : fuzzyFilter(this.all, text, (item) => `${item.title} ${item.group} ${item.detail ?? ""}`);
        this.rows = createRows(this.items, text === "");
        this.start = 0;
        // Searching takes the cursor to the best match.
        const kept = text === "" ? this.items.findIndex(({ id }) => id === before) : 0;
        this.picked = Math.max(0, kept);
        if (this.chosen?.id !== before) {
            this.from = 0;
        }
        this.options.redraw();
    }

    handleInput(data: string) {
        const keys = getKeybindings();
        const searched = this.search.getValue() !== "";
        if (this.note !== undefined) {
            this.note = undefined;
            this.options.redraw();
        }
        if (this.options.closeKeys.some((key) => matchesKey(data, key))) {
            this.options.close();
        } else if (keys.matches(data, "tui.select.cancel")) {
            if (this.reading) {
                this.read(false);
            } else if (searched) {
                this.search.setValue("");
                this.filter();
            } else {
                this.options.close();
            }
        } else if (this.options.tabs && (matchesKey(data, "tab") || matchesKey(data, "shift+tab"))) {
            const { labels, current, choose } = this.options.tabs;
            choose((current + (matchesKey(data, "tab") ? 1 : labels.length - 1)) % labels.length);
        } else if (matchesKey(data, "tab")) {
            this.read(!this.reading);
        } else if (matchesKey(data, "right") && !this.reading && !searched) {
            this.read(true);
        } else if (matchesKey(data, "left") && (this.reading || !searched)) {
            this.read(false);
        } else if (matchesKey(data, "pageUp")) {
            this.move(1 - this.height);
        } else if (matchesKey(data, "pageDown")) {
            this.move(this.height - 1);
        } else if (keys.matches(data, "tui.select.up")) {
            if (this.reading) {
                this.move(-1);
            } else {
                this.choose(this.picked - 1);
            }
        } else if (keys.matches(data, "tui.select.down")) {
            if (this.reading) {
                this.move(1);
            } else {
                this.choose(this.picked + 1);
            }
        } else if (this.reading) {
            if (matchesKey(data, "home")) {
                this.move(-this.total);
            } else if (matchesKey(data, "end")) {
                this.move(this.total);
            } else if (data === " ") {
                this.move(this.height - 1);
            } else if (data === "q") {
                this.options.close();
            }
        } else if (keys.matches(data, "tui.select.confirm")) {
            this.use();
        } else {
            const before = this.search.getValue();
            this.search.handleInput(data);
            if (this.search.getValue() !== before) {
                this.filter();
            } else {
                this.options.redraw();
            }
        }
    }

    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
        const onList = this.isWide ? event.x < this.listWidth + 2 : !this.reading;
        if (event.type === "wheel" && event.wheelDelta) {
            if (onList) {
                this.choose(this.picked + Math.sign(event.wheelDelta));
            } else {
                this.move(Math.sign(event.wheelDelta) * WHEEL);
            }
            return { handled: true };
        }
        if (event.button !== "left" || (event.type !== "press" && event.type !== "click")) {
            return undefined;
        }
        if (event.y === 0 && this.options.tabs) {
            const tab = event.type === "click" ? this.tabAt(event.x) : undefined;
            if (tab !== undefined && tab !== this.options.tabs.current) {
                this.options.tabs.choose(tab);
            }
            return { handled: true };
        }
        if (!onList) {
            this.read(true);
            return { handled: true };
        }
        // The top border, the search and its gap are above the list.
        const row = this.rows[this.start + event.y - 1 - ABOVE_LIST];
        if (row?.kind === "item" && event.y - 1 - ABOVE_LIST < this.height - ABOVE_LIST) {
            this.read(false);
            this.choose(row.index);
            if (event.type === "click") {
                this.use();
            }
        }
        return { handled: true };
    }

    private tabAt(column: number) {
        let start = BEFORE_TITLE;
        for (const [i, label] of (this.options.tabs?.labels ?? []).entries()) {
            const end = start + visibleWidth(label) + 2;
            if (column >= start && column < end) {
                return i;
            }
            start = end + BETWEEN_TABS - 2;
        }
        return undefined;
    }

    // The names of the screens, the one shown standing out; or the title alone.
    private heading() {
        const { theme, title, tabs } = this.options;
        if (!tabs) {
            return theme.fg("text", theme.bold(title));
        }
        return tabs.labels
            .map((label, i) =>
                i === tabs.current ? theme.inverse(theme.fg("accent", ` ${label} `)) : theme.fg("muted", ` ${label} `),
            )
            .join(" ".repeat(BETWEEN_TABS - 2));
    }

    render(width: number) {
        const { theme, border, terminalRows, texts } = this.options;
        this.height = Math.max(ABOVE_LIST + 1, terminalRows() - FIXED_ROWS);
        this.isWide = width >= COLUMNS_FOR_TWO;
        const inside = Math.max(1, width - 4);
        this.listWidth = this.isWide
            ? Math.max(MIN_LIST, Math.min(MAX_LIST, Math.floor(inside * PART_OF_LIST)))
            : inside;
        const contentWidth = this.isWide ? inside - this.listWidth - visibleWidth(SEPARATOR) : inside;
        const fit = (text: string, columns: number) => {
            const cut = truncateToWidth(text, columns, "…");
            return cut + " ".repeat(Math.max(0, columns - visibleWidth(cut)));
        };

        const list = this.isWide || !this.reading ? this.drawList(this.listWidth) : [];
        const content = this.isWide || this.reading ? this.drawContent(contentWidth) : [];
        const body = Array.from({ length: this.height }, (_, row) => {
            if (!this.isWide) {
                return fit((this.reading ? content : list)[row] ?? "", inside);
            }
            return (
                fit(list[row] ?? "", this.listWidth) +
                border(SEPARATOR) +
                fit(content[row] ?? "", contentWidth)
            );
        });

        const place = this.total > this.height ? `${Math.min(this.from + this.height, this.total)}/${this.total}` : "";
        const said = this.note ?? (this.reading ? texts.reading : texts.list);
        const help = trim(said, Math.max(0, inside - place.length - 1), "end");
        const gap = " ".repeat(Math.max(0, inside - visibleWidth(help) - place.length));
        const side = (line: string) => `${border("│")} ${line} ${border("│")}`;
        return [
            titledBorder(theme, border, width, this.heading()),
            ...body.map(side),
            side(theme.fg(this.note === undefined ? "dim" : "accent", help) + theme.fg("dim", gap + place)),
            border(`╰${"─".repeat(Math.max(0, width - 2))}╯`),
        ];
    }

    private drawList(width: number) {
        const { theme, texts } = this.options;
        const height = this.height - ABOVE_LIST;
        this.start = scroll(this.rows, this.picked, this.start, height);
        const rows = this.rows.slice(this.start, this.start + height).map((row) => {
            if (row.kind === "empty") {
                return "";
            }
            if (row.kind === "group") {
                return theme.fg("muted", theme.bold(trim(row.text, width, "end")));
            }
            const isPicked = row.index === this.picked;
            const mark = isPicked ? "› " : "  ";
            const detail = row.item.detail ? `  ${row.item.detail}` : "";
            const name = trim(row.item.title, width - 2, "end");
            const color = isPicked ? "accent" : "text";
            return (
                theme.fg(color, mark + name) +
                theme.fg("dim", trim(detail, Math.max(0, width - 2 - visibleWidth(name)), "end"))
            );
        });
        const found = rows.length > 0 ? rows : [theme.fg("muted", texts.noResults)];
        return [this.search.render(width)[0] ?? "", "", ...found];
    }

    private drawContent(width: number) {
        const item = this.chosen;
        if (!item) {
            this.total = 0;
            return [];
        }
        this.options.shows?.(item);
        const key = `${item.id}:${width}`;
        let lines = this.drawn.get(key);
        if (!lines) {
            lines = this.options.content(item, width);
            this.drawn.set(key, lines);
        }
        this.total = lines.length;
        if (this.startLine) {
            this.from = this.startLine(lines);
            this.startLine = undefined;
        }
        this.from = Math.max(0, Math.min(this.from, this.total - this.height));
        return lines.slice(this.from, this.from + this.height);
    }
}
