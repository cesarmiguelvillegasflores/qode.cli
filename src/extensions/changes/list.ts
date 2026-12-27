import { join } from "node:path";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { Input, fuzzyFilter, visibleWidth } from "@earendil-works/pi-tui";
import type { Tree, File, Changes } from "../../shared/changes.ts";
import { scroll } from "../../shared/rows.ts";
import { escapeLine, trim } from "../../shared/text.ts";
import { adjust, onBothSides, paintCounter, paintType } from "./line.ts";
import { texts } from "./texts.ts";

// The search and a gap.
const ROWS_ABOVE = 2;
// The mark of the chosen one, the letter of the change and a space after each.
const INDENT = 4;

export interface Selectable {
    file: File;
    // Those of its worktree.
    changes: Changes;
    // Absolute.
    path: string;
    // Already reviewed by the user.
    reviewed?: boolean;
}

type Row =
    | { kind: "empty" }
    // A worktree's title.
    | { kind: "group"; tree: Tree }
    // What is to be reviewed, or what was, with how many; and that there is nothing.
    | { kind: "section"; reviewed: boolean; count: number }
    | { kind: "nothing" }
    // `index` is the position in the list.
    | { kind: "item"; selectable: Selectable; index: number };

// The changed files of each worktree, with search: the left column.
export class List {
    readonly search: Input;
    private readonly theme: Theme;
    private trees: readonly Tree[] = [];
    private items: Selectable[] = [];
    private rows: Row[] = [];
    private index = 0;
    private start = 0;

    constructor(trees: readonly Tree[], theme: Theme) {
        this.theme = theme;
        this.search = new Input({
            prompt: "",
            placeholder: texts().find,
            placeholderStyle: (text) => theme.fg("muted", text),
        });
        this.replaceIt(trees);
    }

    get picked(): Selectable | undefined {
        return this.items[this.index];
    }

    // "2/5", or nothing if none match.
    get position() {
        return this.picked ? `${this.index + 1}/${this.items.length}` : "";
    }

    /** What was read again, without losing the search or the chosen one. */
    replaceIt(trees: readonly Tree[]) {
        const before = this.picked?.path;
        const { index } = this;
        this.trees = trees;
        this.filter();
        if (before === undefined || !this.choose(before)) {
            // It has no changes anymore: whatever is left in its place.
            this.index = Math.max(0, Math.min(index, this.items.length - 1));
        }
    }

    /** The file to go on with after that one leaves what is to be reviewed: the next or, at the end, the one before. */
    neighbour(path: string) {
        const index = this.items.findIndex((selectable) => selectable.path === path);
        const near = [this.items[index + 1], this.items[index - 1]];
        return near.find((other) => other && other.reviewed === this.items[index]?.reviewed)?.path;
    }

    /** Chooses that file; false if it is not there. */
    choose(path: string) {
        const index = this.items.findIndex((selectable) => selectable.path === path);
        this.index = Math.max(0, index);
        return index >= 0;
    }

    // Without going past the ends.
    move(steps: number) {
        this.index = Math.max(0, Math.min(this.index + steps, this.items.length - 1));
    }

    // A key for the search.
    write(data: string) {
        const before = this.search.getValue();
        this.search.handleInput(data);
        if (this.search.getValue() !== before) {
            this.index = 0;
            this.start = 0;
            this.filter();
        }
    }

    private filter() {
        const text = this.search.getValue();
        const searching = text.trim() !== "";
        this.items = [];
        this.rows = [];
        const shown = this.trees.map((tree) => {
            const { files } = tree.changes;
            return { tree, files: searching ? fuzzyFilter(files, text, ({ path }) => path) : files };
        });
        // In the review the files go by section, and with one worktree its name is said once.
        const inSections = this.trees.some(({ section }) => section !== undefined);
        const one = new Set(this.trees.map(({ changes }) => changes.root)).size === 1;
        if (inSections && one && this.trees[0]) {
            this.rows.push({ kind: "group", tree: this.trees[0] });
        }
        let section: Tree["section"];
        for (const { tree, files } of shown) {
            const { changes } = tree;
            const reviewed = tree.section === "reviewed";
            // Without searching all are seen, also those with no changes.
            if (searching && files.length === 0) {
                continue;
            }
            if (tree.section !== section) {
                section = tree.section;
                const count = shown.filter((each) => each.tree.section === section).reduce((sum, each) => sum + each.files.length, 0);
                if (this.rows.length > 0) {
                    this.rows.push({ kind: "empty" });
                }
                this.rows.push({ kind: "section", reviewed, count });
                if (count === 0) {
                    this.rows.push({ kind: "nothing" });
                }
            } else if (!inSections && this.rows.length > 0) {
                this.rows.push({ kind: "empty" });
            }
            if (!inSections || (!one && files.length > 0)) {
                this.rows.push({ kind: "group", tree });
            }
            for (const file of files) {
                const selectable = { file, changes, path: join(changes.root, file.path), ...(reviewed && { reviewed }) };
                this.rows.push({ kind: "item", selectable, index: this.items.length });
                this.items.push(selectable);
            }
        }
    }

    // At that row of the last drawing.
    private itemAt(y: number) {
        const row = y < ROWS_ABOVE ? undefined : this.rows[this.start + y - ROWS_ABOVE];
        return row?.kind === "item" ? row : undefined;
    }

    hasFileAt(y: number) {
        return this.itemAt(y) !== undefined;
    }

    /** Chooses the file on that row; false if there is none. */
    press(y: number) {
        const row = this.itemAt(y);
        this.index = row?.index ?? this.index;
        return row !== undefined;
    }

    /** `height` rows of `width` columns. `isActive` if it has the keyboard. */
    draw(width: number, height: number, active: boolean): string[] {
        const spot = Math.max(1, height - ROWS_ABOVE);
        this.start = scroll(this.rows, this.index, this.start, spot);
        const visibleOnes = this.rows.slice(this.start, this.start + spot);
        const lines = [
            this.search.render(width)[0] ?? "",
            "",
            ...(visibleOnes.length > 0
                ? visibleOnes.map((row) => this.drawRow(row, width, active))
                : [this.theme.fg("muted", trim(texts().noResults, width, "end"))]),
        ];
        return Array.from({ length: height }, (_, i) => adjust(lines[i] ?? "", width));
    }

    private drawRow(row: Row, width: number, active: boolean) {
        const { theme } = this;
        if (row.kind === "empty") {
            return "";
        }
        if (row.kind === "group") {
            return this.drawTree(row.tree, width);
        }
        if (row.kind === "section") {
            const t = texts();
            const name = `${row.reviewed ? t.wasReviewed : t.toReview} ${row.count}`;
            return theme.fg(row.reviewed ? "dim" : "accent", theme.bold(trim(name, width, "end")));
        }
        if (row.kind === "nothing") {
            return theme.fg("dim", trim(`  ${texts().nothingToReview}`, width, "end"));
        }
        const { file } = row.selectable;
        const chosen = row.index === this.index;
        const counter = paintCounter(theme, file);
        // With little room the name matters most.
        const isFree = width - INDENT - visibleWidth(counter) - 1;
        const name = trim(escapeLine(file.path), isFree > 4 ? isFree : width - INDENT, "start");
        const left =
            `${chosen ? theme.fg("accent", "▌") : row.selectable.reviewed ? theme.fg("success", "✓") : " "} ${paintType(theme, file)} ` +
            theme.fg("text", chosen ? theme.bold(name) : name);
        const line = adjust(onBothSides(left, counter, width), width);
        return chosen && active ? theme.bg("selectedBg", line) : line;
    }

    // "master · recipes": the branch and the folder.
    private drawTree(tree: Tree, width: number) {
        const { branch, name, changes } = tree;
        const { theme } = this;
        // In the review, the sections say it.
        const clean = changes.files.length === 0 && tree.section === undefined ? theme.fg("dim", texts().clean) : "";
        const folder = escapeLine(name);
        // If both do not fit, the branch is trimmed.
        const isFree = width - (clean === "" ? 0 : visibleWidth(clean) + 1);
        const shortBranch = branch && trim(escapeLine(branch), Math.max(isFree - visibleWidth(folder) - 3, 0), "end");
        const rest = trim(shortBranch ? ` · ${folder}` : folder, isFree - visibleWidth(shortBranch ?? ""), "end");
        return onBothSides(theme.fg("accent", theme.bold(shortBranch ?? "")) + theme.fg("muted", rest), clean, width);
    }
}
