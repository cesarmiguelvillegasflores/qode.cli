import type { Theme } from "@earendil-works/pi-coding-agent";
import { Input, fuzzyFilter, getKeybindings, isKeyRepeat, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, Focusable, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { markOf } from "../../shared/live.ts";
import type { LiveState } from "../../shared/live.ts";
import { SESSIONS_KEY } from "../../shared/shortcuts.ts";
import type { Item } from "../../shared/rows.ts";
import { frameLines, frameSide } from "../../shared/frame.ts";
import { Menu } from "../../shared/menu.ts";
import { sessionTitle } from "../../shared/session.ts";
import { escapeLine, trim } from "../../shared/text.ts";
import { age } from "./sessions.ts";
import type { Session } from "./sessions.ts";
import { texts } from "./texts.ts";

export const VIEW_WIDTH = 78;

const MARGIN = 3;
// A longer branch is cut, so the title is still read.
const BRANCH = 28;

export type Selection = { kind: "session"; session: Session } | { kind: "new" } | { kind: "parallel" } | { kind: "all" };

interface Row extends Item {
    selectionMade: Selection;
}

export interface Options {
    sessions: readonly Session[];
    now: number;
    // What each one open in a terminal, this one included, is doing.
    open?: ReadonlyMap<string, LiveState>;
    onChoose: (selectionMade: Selection) => void;
    // Saves the name; empty removes it. If it cannot, it says so and returns false.
    rename: (session: Session, name: string) => boolean;
    theme: Theme;
    terminalRows: () => number;
    border: (text: string) => string;
    close: () => void;
}

function whereAndWhen({ branch, deleted, modified }: Session, now: number) {
    const when = age(modified, now);
    if (branch === undefined) {
        return when;
    }
    const where = trim(escapeLine(branch), BRANCH, "end");
    return `${deleted ? texts().deleted(where) : where} · ${when}`;
}

// The project's sessions and, when renaming one, its name in the same panel.
export class View implements Component, Focusable {
    private readonly options: Options;
    private readonly menu: Menu<Row>;
    private sessions: readonly Session[];
    private renaming: { session: Session; field: Input } | undefined;
    private withFocus = false;

    constructor(options: Options) {
        this.options = options;
        this.sessions = options.sessions;
        const { theme, now } = options;
        this.menu = new Menu<Row>({
            id: "sesiones",
            items: this.createRows(),
            filter: (rows, search) =>
                search.trim() === "" ? rows : fuzzyFilter(rows, search, ({ title }) => title),
            keysOf: () => [],
            beside: ({ selectionMade }) =>
                selectionMade.kind === "session"
                    ? this.circle(selectionMade.session) + theme.fg("dim", whereAndWhen(selectionMade.session, now))
                    : selectionMade.kind === "all"
                      ? theme.fg("dim", "/resume")
                      : "",
            texts: texts().menu,
            shortcuts: [SESSIONS_KEY],
            theme,
            terminalRows: options.terminalRows,
            border: options.border,
            onChoose: ({ selectionMade }, action) => {
                if (action === "confirm") {
                    options.onChoose(selectionMade);
                } else if (selectionMade.kind === "session") {
                    this.startRenaming(selectionMade.session);
                }
            },
            close: options.close,
        });
    }

    get focused() {
        return this.withFocus;
    }

    // The cursor is drawn where one types.
    set focused(value: boolean) {
        this.withFocus = value;
        this.menu.focused = value && !this.renaming;
        if (this.renaming) {
            this.renaming.field.focused = value;
        }
    }

    invalidate() {}

    render(totalWidth: number) {
        return this.renaming ? this.drawName(this.renaming.field, totalWidth) : this.menu.render(totalWidth);
    }

    handleInput(data: string) {
        if (!this.renaming) {
            this.menu.handleInput(data);
            return;
        }
        const { session, field } = this.renaming;
        const keys = getKeybindings();
        if (matchesKey(data, SESSIONS_KEY)) {
            if (!isKeyRepeat(data)) {
                this.options.close();
            }
        } else if (keys.matches(data, "tui.select.cancel")) {
            this.goBack();
        } else if (keys.matches(data, "tui.select.confirm")) {
            if (!isKeyRepeat(data)) {
                this.save(session, field.getValue());
            }
        } else {
            field.handleInput(data);
        }
    }

    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
        return this.renaming ? { handled: true } : this.menu.handleMouse(event);
    }

    private circle({ id }: Session) {
        const state = this.options.open?.get(id);
        if (!state) {
            return "";
        }
        const [sign, color] = markOf(state);
        return `${this.options.theme.fg(color, sign)} `;
    }

    private createRows(): Row[] {
        const t = texts();
        return [
            ...this.sessions.map((session): Row => ({
                selectionMade: { kind: "session", session },
                group: session.current ? t.groups.current : t.groups.previousOnes,
                title: escapeLine(sessionTitle(session.name, session.firstMessageText)) || t.noMessages,
            })),
            { selectionMade: { kind: "new" }, group: t.groups.more, title: t.new },
            { selectionMade: { kind: "parallel" }, group: t.groups.more, title: t.parallel },
            { selectionMade: { kind: "all" }, group: t.groups.more, title: t.viewAll },
        ];
    }

    private startRenaming(session: Session) {
        const { theme } = this.options;
        const field = new Input({
            prompt: "",
            placeholder: escapeLine(session.firstMessageText) || texts().rename.unnamed,
            placeholderStyle: (text) => theme.fg("muted", text),
        });
        field.setValue(session.name ?? "");
        this.renaming = { session, field };
        this.focused = this.withFocus;
    }

    private goBack() {
        this.renaming = undefined;
        this.focused = this.withFocus;
    }

    private save(session: Session, written: string) {
        const name = written.trim();
        if (name !== (session.name ?? "")) {
            if (!this.options.rename(session, name)) {
                return;
            }
            const { name: _previous, ...rest } = session;
            const renamed: Session = { ...rest, ...(name !== "" && { name }) };
            this.sessions = this.sessions.map((candidate) => (candidate.id === session.id ? renamed : candidate));
            this.menu.replaceIt(this.createRows());
        }
        this.goBack();
    }

    private drawName(field: Input, totalWidth: number) {
        const { theme, border } = this.options;
        const width = totalWidth - 2 * frameSide(totalWidth);
        const margin = Math.min(MARGIN, Math.floor(width / 4));
        const inner = Math.max(1, width - 2 * margin);
        const line = (text = "") =>
            " ".repeat(margin) + text + " ".repeat(Math.max(0, width - margin - visibleWidth(text)));
        const t = texts().rename;
        const help = field.getValue().trim() === "" ? t.emptyHelp : t.help;
        return frameLines(
            [
                line(),
                line(theme.fg("accent", theme.bold(trim(t.title, inner, "end")))),
                line(),
                line(field.render(inner)[0]),
                line(),
                line(theme.fg("dim", trim(help, inner, "end"))),
                line(),
            ],
            totalWidth,
            border,
        );
    }
}
