import type { Theme } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRepeat, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, Focusable, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { CHANGES_KEY, COMPARE_KEY, EDITOR_KEY, LAZYGIT_KEY, NULL_KEY, REVIEWED_KEY } from "../../shared/shortcuts.ts";
import { titledBorder } from "../../shared/box.ts";
import { addUp } from "../../shared/changes.ts";
import type { Tree } from "../../shared/changes.ts";
import type { OpenEditor } from "../../shared/editor/file.ts";
import { MINI_WIDTH } from "../../shared/pet.ts";
import { trim } from "../../shared/text.ts";
import type { Comparison } from "./comparison.ts";
import type { Zone } from "../../shared/zones.ts";
import type { Host, Guide } from "./guide.ts";
import { adjust, onBothSides, paintCounter } from "./line.ts";
import { List } from "./list.ts";
import type { Selectable } from "./list.ts";
import { drawFooter } from "./footer.ts";
import type { Action, Button, PlacedButton } from "./footer.ts";
import { texts } from "./texts.ts";
import { Viewer } from "./viewer.ts";
import type { Options as ViewerOptions, Span } from "./viewer.ts";

// The two borders and the help.
const FIXED_ROWS = 3;
// A border and a space on each side.
const SIDES = 4;
const SEPARATOR = " │ ";
// With fewer columns, the list and the diff take turns.
const COLUMNS_FOR_TWO = 80;
const PART_OF_LIST = 0.3;
const MIN_LIST = 28;
const MAX_LIST = 50;
// null in miniature below the list, if that leaves the list enough rows.
const NULL_HEIGHT = 4;
const HEIGHT_FOR_NULL = 16;

export interface Options extends ViewerOptions {
    trees: readonly Tree[];
    // The absolute path of the one opened right away, with the keyboard on its diff: leaving it
    // closes everything.
    initial?: string | undefined;
    // An editor for that file, which calls `close` when done, or why it cannot be done.
    openEditor: (picked: Selectable, line: number | undefined, close: () => void) => Promise<OpenEditor | string>;
    // Opens it in the user's editor. After closing it, the view's `reread()` must be called.
    openInItsOwn: (picked: Selectable, line: number | undefined) => void;
    // Whether it is also used to edit here.
    alwaysInItsOwn: () => boolean;
    // The changes there are now, compared with that.
    reread: (comparison: Comparison) => Promise<readonly Tree[] | undefined>;
    // What the files are compared with, and what else they can be.
    comparison?: {
        current: Comparison;
        available: readonly Comparison[];
        chosen: (comparison: Comparison) => void;
        // Marks as reviewed what there is now; false if it could not.
        markReviewed: () => Promise<boolean>;
    };
    // After closing it, the view's `reread()` must be called.
    openLazygit: () => void;
    // null, if it is not busy elsewhere.
    createGuide?: (host: Host) => Guide;
    theme: Theme;
    terminalRows: () => number;
    border: (text: string) => string;
    close: () => void;
}

// Where each thing ended up in the last drawing, for the mouse.
interface Spot {
    // The first column of the diff; 0 if it takes the whole width.
    diff: number;
    buttons: readonly PlacedButton[];
    width: number;
    // The rows of the body, between the borders and the footer.
    height: number;
}

// Full screen: the changed files on the left and, on the right, the chosen one whole with its
// changes, where it is also edited. The keyboard is on one of the two.
export class View implements Component, Focusable {
    private readonly options: Options;
    private trees: readonly Tree[];
    private readonly list: List;
    private readonly viewer: Viewer;
    private inDiff = false;
    // In the diff's place, and then the keyboard is its own.
    private isEditing: OpenEditor | undefined;
    private opening = false;
    private closed = false;
    private notice = "";
    private focusedOne = false;
    private compared: Comparison;
    private readonly guide: Guide | undefined;
    private spot: Spot;

    constructor(options: Options) {
        this.options = options;
        this.compared = options.comparison?.current ?? "uncommitted";
        this.trees = options.trees;
        this.list = new List(options.trees, options.theme);
        this.viewer = new Viewer(options);
        if (options.initial !== undefined) {
            this.inDiff = this.list.choose(options.initial);
        }
        this.viewer.show(this.list.picked);
        this.spot = { diff: 0, buttons: [], width: 0, height: options.terminalRows() - FIXED_ROWS };
        this.guide = options.createGuide?.({
            home: () => this.nullHome(),
            highlight: (span) => this.viewer.highlight(span),
            zoneOf: (span) => this.zoneOf(span),
            redraw: options.redraw,
        });
    }

    get focused() {
        return this.focusedOne;
    }

    // The cursor is drawn in the search.
    set focused(value: boolean) {
        this.focusedOne = value;
        this.list.search.focused = value && !this.inDiff && !this.isEditing;
        if (this.isEditing) {
            this.isEditing.editor.focused = value;
        }
    }

    dispose() {
        this.closed = true;
        this.guide?.close();
        this.isEditing?.release();
        this.isEditing = undefined;
    }

    invalidate() {
        this.viewer.forgetColors();
        this.isEditing?.editor.invalidate();
    }

    handleInput(data: string) {
        if (this.isEditing) {
            this.isEditing.editor.handleInput(data);
            return;
        }
        if (this.guide?.key(data)) {
            return;
        }
        this.notice = "";
        if (matchesKey(data, CHANGES_KEY)) {
            // Holding down the key that opened it does not close it.
            if (!isKeyRepeat(data)) {
                this.options.close();
            }
        } else if (matchesKey(data, EDITOR_KEY)) {
            this.askToEdit(data, true);
        } else if (matchesKey(data, COMPARE_KEY)) {
            this.compareWithNext();
        } else if (matchesKey(data, REVIEWED_KEY)) {
            if (!isKeyRepeat(data)) {
                void this.markReviewed();
            }
        } else if (matchesKey(data, LAZYGIT_KEY)) {
            if (!isKeyRepeat(data)) {
                this.options.openLazygit();
            }
        } else if (this.guide && matchesKey(data, NULL_KEY)) {
            this.explain(data);
        } else if (matchesKey(data, "tab")) {
            this.askToEdit(data);
        } else if (this.inDiff) {
            this.diffKey(data);
        } else {
            this.listKey(data);
        }
    }

    private listKey(data: string) {
        const keys = getKeybindings();
        if (keys.matches(data, "tui.select.cancel")) {
            this.options.close();
        } else if (keys.matches(data, "tui.select.confirm")) {
            this.moveToDiff(this.list.picked !== undefined);
        } else if (keys.matches(data, "tui.select.up")) {
            this.change(-1);
        } else if (keys.matches(data, "tui.select.down")) {
            this.change(1);
        } else if (keys.matches(data, "tui.select.pageUp")) {
            this.viewer.scroll(-this.viewer.page);
        } else if (keys.matches(data, "tui.select.pageDown")) {
            this.viewer.scroll(this.viewer.page);
        } else {
            this.list.write(data);
            this.viewer.show(this.list.picked);
        }
    }

    private diffKey(data: string) {
        // Before cancelling: with something selected, ctrl+c copies it.
        if (this.viewer.key(data)) {
            return;
        }
        if (getKeybindings().matches(data, "tui.select.cancel")) {
            if (this.viewer.release()) {
                return;
            }
            if (this.options.initial !== undefined) {
                this.options.close();
            } else {
                this.moveToDiff(false);
            }
        } else if (matchesKey(data, "e")) {
            this.askToEdit(data);
        }
    }

    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
        const { diff, buttons } = this.spot;
        // With a single column, it is the one that has the keyboard.
        const overDiff = diff === 0 ? this.inDiff || this.isEditing !== undefined : event.x >= diff;
        const footer = event.y === event.height - 2;
        if (this.isEditing) {
            const { editor } = this.isEditing;
            const presses = event.type === "click" && event.button === "left";
            // Dragging to select can leave its area.
            if (event.type === "drag" || (overDiff && !footer)) {
                return editor.handleMouse({ ...event, x: event.x - (diff || SIDES / 2), y: event.y - 1 });
            }
            if (footer && presses) {
                editor.pressFooter(event.x - SIDES / 2);
            } else if (presses && this.list.hasFileAt(event.y - 1)) {
                // Going to another file: with unsaved changes, it asks and stays.
                editor.exit();
            }
            if (this.isEditing || !presses || footer) {
                return { handled: true };
            }
        }
        if (event.y === 0 && event.type === "click" && event.button === "left") {
            this.compareWithNext();
            return { handled: true };
        }
        if (this.guide?.talking && event.button === "left" && event.type === "press") {
            // Pointing at or choosing something else: null is done with this.
            this.guide.terminate();
        }
        const inViewer = { ...event, x: event.x - (diff || SIDES / 2), y: event.y - 1 };
        if (event.type === "wheel" && event.wheelDelta) {
            if (overDiff) {
                this.viewer.handleMouse(inViewer);
            } else {
                this.change(Math.sign(event.wheelDelta));
            }
        } else if (event.type === "drag" || (event.type === "press" && overDiff && !footer)) {
            if (event.type === "press") {
                this.moveToDiff(this.list.picked !== undefined);
            }
            return this.viewer.handleMouse(inViewer);
        } else if (event.type === "click" && event.button === "left") {
            this.notice = "";
            if (footer) {
                const x = event.x - SIDES / 2;
                const button = buttons.find(({ from, upTo }) => x >= from && x < upTo);
                if (button) {
                    this.make(button.action);
                }
            } else if (!overDiff && this.list.press(event.y - 1)) {
                this.viewer.show(this.list.picked);
                // With both columns, its diff is already visible.
                this.moveToDiff(diff === 0);
            }
        }
        return { handled: true };
    }

    private make(action: Action) {
        switch (action) {
            case "edit":
                this.askToEdit();
                break;
            case "inItsOwn":
                this.askToEdit(undefined, true);
                break;
            case "explain":
                this.explain();
                break;
            case "lazygit":
                this.options.openLazygit();
                break;
            case "compare":
                this.compareWithNext();
                break;
            case "reviewed":
                void this.markReviewed();
                break;
        }
    }

    private compareWithNext() {
        const { comparison } = this.options;
        if (!comparison) {
            return;
        }
        const { available } = comparison;
        this.compared = available[(available.indexOf(this.compared) + 1) % available.length]!;
        this.notice = "";
        comparison.chosen(this.compared);
        void this.reread();
    }

    private async markReviewed() {
        const done = await this.options.comparison?.markReviewed().catch(() => false);
        if (done === undefined) {
            return;
        }
        this.notice = done ? texts().marked : texts().notMarked;
        await this.reread();
    }

    // What is selected in the chosen file or, with nothing, its changes.
    private explain(key?: string) {
        const { picked } = this.list;
        const { lines } = this.viewer;
        if (!this.guide || !picked || (key && isKeyRepeat(key))) {
            return;
        }
        if (!lines) {
            this.notice = this.viewer.readingChosen ? "" : texts().cannotSeeIt;
            return;
        }
        const { pointed, pointedEmpty, firstChange: change } = this.viewer;
        if (pointedEmpty) {
            this.notice = texts().pointedEmpty;
            return;
        }
        // It is explained in the file, and then one usually wants to look around it.
        this.moveToDiff(true);
        this.guide.explain({ picked, lines, pointed, change });
    }

    private nullHome(): Zone | undefined {
        const { diff, height } = this.spot;
        if (diff === 0 || height < HEIGHT_FOR_NULL) {
            return undefined;
        }
        // The last rows of the body, after the top border.
        return { id: "null", row: 1 + height - NULL_HEIGHT, col: SIDES / 2, width: MINI_WIDTH, height: NULL_HEIGHT };
    }

    private zoneOf(span: Span): Zone {
        const { diff, width } = this.spot;
        const col = diff || SIDES / 2;
        const { row, height } = this.viewer.spotOf(span);
        return { id: "change", row: 1 + row, col, width: Math.max(1, width - col - SIDES / 2), height, border: "inside" };
    }

    private change(steps: number) {
        this.list.move(steps);
        this.viewer.show(this.list.picked);
    }

    private moveToDiff(value: boolean) {
        this.inDiff = value;
        this.focused = this.focusedOne;
    }

    private askToEdit(key?: string, inItsOwn = this.options.alwaysInItsOwn()) {
        const { picked } = this.list;
        // What is no longer there cannot be edited.
        if (!picked || picked.file.kind === "deleted" || (key && isKeyRepeat(key))) {
            return;
        }
        if (inItsOwn) {
            this.options.openInItsOwn(picked, this.viewer.currentLine);
        } else {
            void this.edit(picked);
        }
    }

    private async edit(picked: Selectable) {
        if (this.opening) {
            return;
        }
        this.opening = true;
        try {
            // Where the cursor is: on arrival, the first line that changed.
            const isOpen = await this.options.openEditor(picked, this.viewer.currentLine, () => {
                void this.stopEditing();
            });
            if (typeof isOpen === "string") {
                this.notice = isOpen;
            } else if (this.closed) {
                isOpen.release();
            } else {
                // Another one could have been chosen while it was opening.
                this.list.choose(picked.path);
                this.viewer.show(this.list.picked);
                this.isEditing = isOpen;
                this.focused = this.focusedOne;
            }
        } finally {
            this.opening = false;
        }
        this.options.redraw();
    }

    // Back to the diff, now with what was saved.
    private async stopEditing() {
        this.isEditing?.release();
        this.isEditing = undefined;
        this.focused = this.focusedOne;
        await this.reread();
    }

    /** Says something in the footer, until the next key. */
    announce(text: string) {
        this.notice = text;
        this.options.redraw();
    }

    /** Reads the changes again, as they could have changed outside the view. */
    async reread() {
        const compared = this.compared;
        const trees = await this.options.reread(compared).catch(() => undefined);
        // Another comparison could have been chosen meanwhile.
        if (trees && compared === this.compared) {
            this.trees = trees;
            this.list.replaceIt(trees);
            this.viewer.show(this.list.picked);
            if (!this.list.picked) {
                this.moveToDiff(false);
            }
        }
        this.options.redraw();
    }

    render(width: number) {
        const { theme, border } = this.options;
        const files = this.trees.flatMap(({ changes }) => changes.files);
        const inner = Math.max(1, width - SIDES);
        const height = Math.max(1, this.options.terminalRows() - FIXED_ROWS);
        this.spot.width = width;
        this.spot.height = height;
        const t = texts();
        const total = `${theme.fg("muted", `${t.files(files.length)} ·`)} ${paintCounter(theme, addUp(files))}`;
        const title = this.drawTitle(width - visibleWidth(total));
        const row = (text: string) => `${border("│")} ${text} ${border("│")}`;
        return [
            titledBorder(theme, border, width, title, total),
            ...this.drawBody(inner, height, width >= COLUMNS_FOR_TWO).map(row),
            row(adjust(this.drawFooter(inner), inner)),
            border(`╰${"─".repeat(Math.max(0, width - 2))}╯`),
        ];
    }

    // The comparisons, with the chosen one marked, or only that one if they do not all fit.
    private drawTitle(width: number) {
        const { theme, comparison } = this.options;
        const t = texts();
        const name = theme.fg("accent", theme.bold(t.title));
        const worktrees = theme.fg("muted", ` · ${t.worktrees(this.trees.length)}`);
        if (!comparison) {
            return name + worktrees;
        }
        const tabs = comparison.available.map((each) =>
            each === this.compared
                ? theme.bg("selectedBg", theme.fg("accent", theme.bold(` ${t.comparisons[each]} `)))
                : theme.fg("dim", ` ${t.comparisons[each]} `),
        );
        const whole = `${name} ${tabs.join("")}${worktrees}`;
        // The border, its marker and the gaps around them.
        return visibleWidth(whole) + 10 <= width ? whole : `${name} · ${theme.fg("accent", t.comparisons[this.compared])}`;
    }

    private drawBody(width: number, height: number, two: boolean): string[] {
        const { list, inDiff, guide } = this;
        const editor = this.isEditing?.editor;
        const drawRight = (spot: number) =>
            editor ? editor.draw(spot, height).slice(0, height) : this.viewer.draw(spot, height, inDiff);
        if (!two) {
            this.spot.diff = 0;
            return inDiff || editor ? drawRight(width) : list.draw(width, height, true);
        }
        const ofList = Math.max(MIN_LIST, Math.min(Math.floor(width * PART_OF_LIST), MAX_LIST));
        const before = ofList + SEPARATOR.length;
        this.spot.diff = SIDES / 2 + before;
        const right = drawRight(width - before);
        const separator = this.options.border(SEPARATOR);
        const home = guide && this.nullHome() ? ["", ...guide.drawHome(ofList)] : [];
        const left = [
            ...list.draw(ofList, height - home.length, !inDiff && !editor),
            ...home.map((line) => adjust(line, ofList)),
        ];
        return left.map((line, i) => line + separator + right[i]);
    }

    private drawFooter(width: number) {
        const { theme } = this.options;
        this.spot.buttons = [];
        if (this.isEditing) {
            return this.isEditing.editor.drawFooter(width);
        }
        if (this.notice !== "") {
            return theme.fg("warning", trim(this.notice, width, "end"));
        }
        const { position, picked } = this.list;
        const t = texts();
        if (this.guide?.talking) {
            return onBothSides(theme.fg("dim", trim(t.nullHelp, width, "end")), theme.fg("dim", position), width);
        }
        const buttons: Button[] = [];
        if (this.options.comparison) {
            buttons.push({ action: "compare", text: t.compare });
            if (picked) {
                buttons.push({ action: "reviewed", text: t.reviewed });
            }
        }
        if (picked && picked.file.kind !== "deleted") {
            // In the list, letters belong to the search.
            buttons.push({ action: "edit", text: this.inDiff ? t.editDiff : t.editList });
            if (!this.options.alwaysInItsOwn()) {
                buttons.push({ action: "inItsOwn", text: t.inItsOwn });
            }
        }
        if (this.guide && picked && !picked.file.opaque && !this.viewer.pointedEmpty) {
            buttons.push({
                action: "explain",
                text: this.viewer.pointed ? t.explainPointed : t.explain,
            });
        }
        buttons.push({ action: "lazygit", text: t.lazygit });
        const help = this.inDiff ? t.diffHelp(this.options.initial !== undefined) : t.listHelp;
        const { line, placedItems } = drawFooter(theme, buttons, help, position, width);
        this.spot.buttons = placedItems;
        return line;
    }
}
