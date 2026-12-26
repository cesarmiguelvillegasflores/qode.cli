import type { Theme } from "@earendil-works/pi-coding-agent";
import {
    Input,
    getKeybindings,
    getSelectPageIndex,
    isKeyRepeat,
    visibleWidth,
    wrapTextWithAnsi,
} from "@earendil-works/pi-tui";
import type { TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { createRows, scroll } from "../../shared/rows.ts";
import type { Row } from "../../shared/rows.ts";
import type { Content } from "../../shared/null/bubble.ts";
import { escapeText, trim } from "../../shared/text.ts";
import { isHelpKey } from "./key.ts";
import { PARENT, filterOptions } from "./topics.ts";
import type { MenuId, Option } from "./topics.ts";
import { texts } from "./texts.ts";
import type { TopicId } from "./texts.ts";
import type { GuideId } from "../../shared/guides.ts";
import type { AddonsSection } from "../../shared/screens.ts";

// Columns of the content when null says something or the question is typed. With only the
// options, those they need.
const TEXT_WIDTH = 56;
// Columns between the border and the content.
const MARGIN = 3;
// Rows of the list kept before trimming what null says.
const MIN_LIST = 6;
// And those of the text that are always kept: there it warns that a model is missing.
const MIN_TEXT = 2;
// With fewer rows, the padding between parts and next to the borders is removed.
const ROWS_WITH_PADDING = 14;

export type Selection =
    | { kind: "topic"; id: TopicId }
    | { kind: "question"; text: string }
    | { kind: "guide"; id: GuideId }
    | { kind: "doc"; page?: string; section?: number }
    | { kind: "addons"; section: AddonsSection }
    | { kind: "my-rules" };

export interface TalkOptions {
    // The options of each list.
    options: (menu: MenuId) => Option[];
    // What a search from the first list looks through.
    searchable: () => Option[];
    // Where it opens: a list, with that option chosen.
    start?: { menu: MenuId; picked?: Option["id"] } | undefined;
    theme: Theme;
    // Without a model, null warns instead of starting what needs the agent: the free question
    // and the lessons in which the agent works.
    hasModel: () => boolean;
    needsModel: (topic: TopicId) => boolean;
    environment: NodeJS.ProcessEnv;
    onChoose: (selectionMade: Selection) => void;
    close: () => void;
}

type Color = "accent" | "text" | "muted" | "dim";

// The talk with null, inside the balloon that comes out of it (SpeechBubble): only the options,
// by groups, and a field that searches them. What it explains, it says on choosing one. "Ask
// something else…" leaves only the field, to type the question.
export class Talk implements Content {
    private readonly o: TalkOptions;
    private readonly search: Input;
    private readonly question: Input;
    private mode: "topics" | "question" = "topics";
    private menu: MenuId = "root";
    // What the current list offers, and what of it is shown.
    private offered: Option[] = [];
    private items: Option[] = [];
    private rows: Row<Option>[] = [];
    private picked = 0;
    private start = 0;
    private height = 1;
    private notice: string | undefined;
    // The line of the drawing where the list starts, for clicks.
    private listRow = 0;
    private _focused = false;

    constructor(options: TalkOptions) {
        this.o = options;
        const t = texts();
        const faint = (text: string) => options.theme.fg("muted", text);
        const prompt = options.theme.fg("accent", "› ");
        this.search = new Input({ prompt, placeholder: t.find, placeholderStyle: faint });
        this.question = new Input({
            prompt,
            placeholder: t.write,
            placeholderStyle: faint,
        });
        this.show(options.start?.menu ?? "root", options.start?.picked);
    }

    get focused() {
        return this._focused;
    }

    set focused(value: boolean) {
        this._focused = value;
        this.search.focused = value && this.mode === "topics";
        this.question.focused = value && this.mode === "question";
    }

    // What null is saying now. While choosing, nothing: it speaks on choosing.
    balloonText() {
        return this.notice ?? (this.mode === "question" ? texts().freeQuestion : "");
    }

    // With only the options, the balloon hugs the longest line, so the same margin is left on
    // both sides. It does not change while searching.
    get width() {
        if (this.balloonText() !== "") {
            return TEXT_WIDTH;
        }
        const lines = [this.footer(), ...this.offered.flatMap(({ group, title }) => [group, title])];
        return Math.max(...lines.map(visibleWidth)) + 2 * MARGIN;
    }

    draw(width: number, height: number) {
        const t = texts();
        const blank = " ".repeat(width);
        const padding = height < ROWS_WITH_PADDING ? [] : [blank];
        // Each part with padding after it, and the top one.
        const parts = (...list: string[][]) => [
            ...padding,
            ...list.filter((part) => part.length > 0).flatMap((part) => [...part, ...padding]),
        ];
        if (this.mode === "question") {
            return parts(
                this.drawText(width, height - 2 - 4 * padding.length),
                [this.drawField(width, "")],
                [this.line(width, t.questionHelp, "dim")],
            );
        }

        // Leaving out the field, the footer and the padding.
        const isFree = height - 2 - 4 * padding.length;
        const total = Math.min(createRows(this.offered, true).length, isFree);
        // The warning takes the place of part of the list: the balloon does not grow.
        const said = this.drawText(
            width,
            Math.max(isFree - MIN_LIST, Math.min(MIN_TEXT, isFree - 1)) - padding.length,
        );
        this.height = Math.max(1, total - (said.length > 0 ? said.length + padding.length : 0));
        this.start = scroll(this.rows, this.picked, this.start, this.height);

        const visibleOnes = this.rows.slice(this.start, this.start + this.height);
        const list = visibleOnes.map((row) => this.drawRow(row, width));
        while (list.length < this.height) {
            list.push(blank);
        }
        // Only if not all are seen.
        const counter = this.rows.length > this.height ? `${this.picked + 1}/${this.items.length}` : "";
        this.listRow = padding.length + (said.length > 0 ? said.length + padding.length : 0);
        return parts(said, list, [this.drawField(width, counter)], [this.line(width, this.footer(), "dim")]);
    }

    handleInput(data: string) {
        if (this.mode === "question") {
            this.questionKey(data);
        } else {
            this.themesKey(data);
        }
    }

    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (this.mode !== "topics") {
            return { handled: true };
        }
        if (event.type === "wheel" && event.wheelDelta) {
            this.choose(this.picked + Math.sign(event.wheelDelta));
            return { handled: true };
        }
        if (event.button !== "left" || (event.type !== "press" && event.type !== "click")) {
            return undefined;
        }
        const y = event.y - this.listRow;
        const row = y >= 0 && y < this.height ? this.rows[this.start + y] : undefined;
        if (row?.kind === "item") {
            this.choose(row.index);
            if (event.type === "click") {
                this.use();
            }
        }
        return { handled: true };
    }

    private themesKey(data: string) {
        const keys = getKeybindings();
        const latest = this.items.length - 1;
        const page = getSelectPageIndex(keys, data, this.picked, this.items.length, this.height);
        if (isHelpKey(data, this.search.getValue() === "", this.o.environment)) {
            // Holding down the key that opened it does not close it.
            if (!isKeyRepeat(data)) {
                this.o.close();
            }
        } else if (keys.matches(data, "tui.select.cancel")) {
            if (this.menu === "root") {
                this.o.close();
            } else {
                this.back();
            }
        } else if (keys.matches(data, "tui.select.confirm")) {
            this.use();
        } else if (keys.matches(data, "tui.select.up")) {
            this.choose(this.picked === 0 ? latest : this.picked - 1);
        } else if (keys.matches(data, "tui.select.down")) {
            this.choose(this.picked === latest ? 0 : this.picked + 1);
        } else if (page !== undefined) {
            this.choose(page);
        } else {
            const before = this.search.getValue();
            this.search.handleInput(data);
            if (this.search.getValue() !== before) {
                this.filter();
            }
        }
    }

    private questionKey(data: string) {
        const keys = getKeybindings();
        if (keys.matches(data, "tui.select.cancel")) {
            this.changeMode("topics");
        } else if (keys.matches(data, "tui.input.submit")) {
            const text = this.question.getValue().trim();
            if (text === "") {
                return;
            }
            if (this.o.hasModel()) {
                this.o.onChoose({ kind: "question", text });
            } else {
                this.notice = texts().noModel;
            }
        } else {
            this.question.handleInput(data);
        }
    }

    private use() {
        const option = this.items[this.picked];
        if (option === undefined) {
            return;
        }
        if (option.kind === "other") {
            // A search with no results is usually the question already.
            const query = this.search.getValue().trim();
            if (this.items.length === 1 && query !== "") {
                this.question.setValue(query);
            }
            this.changeMode("question");
        } else if (option.kind === "back") {
            this.back();
        } else if (option.kind === "menu") {
            this.show(option.id as MenuId);
        } else if (option.kind === "guide") {
            this.o.onChoose({ kind: "guide", id: option.id as GuideId });
        } else if (option.kind === "doc") {
            const { page, section } = option;
            this.o.onChoose({
                kind: "doc",
                ...(page !== undefined && { page }),
                ...(section !== undefined && { section }),
            });
        } else if (option.kind === "addons") {
            this.o.onChoose({ kind: "addons", section: option.id.slice("see:".length) as AddonsSection });
        } else if (option.kind === "my-rules") {
            this.o.onChoose({ kind: "my-rules" });
        } else if (!this.o.needsModel(option.id as TopicId) || this.o.hasModel()) {
            this.o.onChoose({ kind: "topic", id: option.id as TopicId });
        } else {
            this.notice = texts().noModel;
        }
    }

    private back() {
        if (this.menu !== "root") {
            // On the option that led here.
            this.show(PARENT[this.menu], this.menu);
        }
    }

    private show(menu: MenuId, picked?: Option["id"]) {
        this.menu = menu;
        this.offered = this.o.options(menu);
        this.search.setValue("");
        this.items = this.offered;
        this.rows = createRows(this.items, true);
        this.picked = Math.max(0, this.items.findIndex(({ id }) => id === picked));
        this.start = 0;
        this.notice = undefined;
    }

    private footer() {
        return this.menu === "root" ? texts().help : texts().submenuHelp;
    }

    private changeMode(mode: "topics" | "question") {
        this.mode = mode;
        this.notice = undefined;
        this.focused = this._focused;
    }

    private choose(index: number) {
        this.picked = Math.max(0, Math.min(index, this.items.length - 1));
        this.notice = undefined;
    }

    private filter() {
        const written = this.search.getValue();
        const list = written.trim() === "" || this.menu !== "root" ? this.offered : this.o.searchable();
        this.items = filterOptions(list, written);
        this.rows = createRows(this.items, this.items === this.offered);
        this.picked = 0;
        this.start = 0;
        this.notice = undefined;
    }

    private paint(color: Color, text: string) {
        return this.o.theme.fg(color, text);
    }

    // What null says, in `height` rows at most: if it does not fit, it is cut.
    private drawText(width: number, height: number) {
        const inner = width - 2 * MARGIN;
        const text = this.balloonText();
        if (inner < 1 || height < 1 || text === "") {
            return [];
        }
        let lines = wrapTextWithAnsi(escapeText(text).replace(/\s+/g, " "), inner);
        if (lines.length > height) {
            lines = lines.slice(0, height);
            lines[height - 1] = trim(`${lines[height - 1]!} …`, inner, "end");
        }
        return lines.map((line) => this.line(width, line, this.notice === undefined ? "text" : "accent"));
    }

    // The search, with the count on the right, or the question field.
    private drawField(width: number, counter: string) {
        const inner = width - 2 * MARGIN;
        if (inner < 1) {
            return " ".repeat(width);
        }
        const margin = " ".repeat(MARGIN);
        const entry = this.mode === "question" ? this.question : this.search;
        // With room to type; otherwise, without the count.
        const side = counter !== "" && inner >= counter.length + 12 ? ` ${counter}` : "";
        return margin + entry.render(inner - side.length)[0] + this.paint("dim", side) + margin;
    }

    private drawRow(row: Row<Option>, width: number) {
        const { theme } = this.o;
        if (row.kind === "empty") {
            return " ".repeat(width);
        }
        if (row.kind === "group") {
            return theme.bold(this.line(width, row.text, "accent"));
        }
        const inner = Math.max(0, width - 2 * MARGIN);
        const title = trim(row.item.title, inner, "end");
        const filler = " ".repeat(Math.max(0, inner - visibleWidth(title)));
        const margin = " ".repeat(Math.min(MARGIN, Math.floor(width / 2)));
        const rest = " ".repeat(Math.max(0, width - 2 * margin.length - inner));
        if (row.index !== this.picked) {
            return margin + this.paint("text", title) + filler + margin + rest;
        }
        const gap = margin.length > 1 ? " " : "";
        const line =
            (gap !== "" ? this.paint("accent", "▌") + margin.slice(2) : margin) +
            this.paint("text", theme.bold(title)) +
            filler +
            margin.slice(gap.length) +
            rest;
        // The mark and the background do not touch the border.
        return gap + theme.bg("selectedBg", line) + gap;
    }

    // A line as wide as the balloon with a text on the left.
    private line(width: number, content: string, color: Color) {
        const inner = width - 2 * MARGIN;
        if (inner < 1) {
            return " ".repeat(Math.max(0, width));
        }
        const text = trim(content, inner, "end");
        const margin = " ".repeat(MARGIN);
        return margin + this.paint(color, text) + " ".repeat(inner - visibleWidth(text)) + margin;
    }
}
