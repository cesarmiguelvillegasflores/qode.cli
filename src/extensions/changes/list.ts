import { join } from "node:path";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { Input, fuzzyFilter, visibleWidth } from "@earendil-works/pi-tui";
import type { Tree, File, Changes } from "../../shared/changes.ts";
import { scroll } from "../../shared/rows.ts";
import { escapeLine, trim } from "../../shared/text.ts";
import { adjust, onBothSides, paintCounter, paintType } from "./line.ts";
import { texts } from "./texts.ts";

// La búsqueda y una separación.
const ROWS_ABOVE = 2;
// La marca del elegido, la letra del cambio y un espacio detrás de cada una.
const INDENT = 4;

export interface Selectable {
    file: File;
    // Los de su worktree.
    changes: Changes;
    // Absoluta.
    path: string;
}

type Row =
    | { kind: "empty" }
    // El título de un worktree.
    | { kind: "group"; tree: Tree }
    // `indice` es la posición en la lista.
    | { kind: "item"; selectable: Selectable; index: number };

// Los archivos cambiados de cada worktree, con búsqueda: la columna izquierda.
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

    // «2/5», o nada si ninguno coincide.
    get position() {
        return this.picked ? `${this.index + 1}/${this.items.length}` : "";
    }

    /** Lo que se volvió a leer, sin perder la búsqueda ni el elegido. */
    replaceIt(trees: readonly Tree[]) {
        const before = this.picked?.path;
        const { index } = this;
        this.trees = trees;
        this.filter();
        if (before === undefined || !this.choose(before)) {
            // Ya no tiene cambios: el que queda en su sitio.
            this.index = Math.max(0, Math.min(index, this.items.length - 1));
        }
    }

    /** Elige ese archivo; false si no está. */
    choose(path: string) {
        const index = this.items.findIndex((selectable) => selectable.path === path);
        this.index = Math.max(0, index);
        return index >= 0;
    }

    // Sin salirse por los extremos.
    move(steps: number) {
        this.index = Math.max(0, Math.min(this.index + steps, this.items.length - 1));
    }

    // Una tecla para la búsqueda.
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
        for (const tree of this.trees) {
            const { changes } = tree;
            const files = searching ? fuzzyFilter(changes.files, text, ({ path }) => path) : changes.files;
            // Sin buscar se ven todos, también los que no tienen cambios.
            if (searching && files.length === 0) {
                continue;
            }
            if (this.rows.length > 0) {
                this.rows.push({ kind: "empty" });
            }
            this.rows.push({ kind: "group", tree });
            for (const file of files) {
                const selectable = { file, changes, path: join(changes.root, file.path) };
                this.rows.push({ kind: "item", selectable, index: this.items.length });
                this.items.push(selectable);
            }
        }
    }

    // En esa fila del último dibujo.
    private itemAt(y: number) {
        const row = y < ROWS_ABOVE ? undefined : this.rows[this.start + y - ROWS_ABOVE];
        return row?.kind === "item" ? row : undefined;
    }

    hasFileAt(y: number) {
        return this.itemAt(y) !== undefined;
    }

    /** Elige el archivo de esa fila; false si no hay ninguno. */
    press(y: number) {
        const row = this.itemAt(y);
        this.index = row?.index ?? this.index;
        return row !== undefined;
    }

    /** `alto` filas de `ancho` columnas. `activa` si tiene el teclado. */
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
        const { file } = row.selectable;
        const chosen = row.index === this.index;
        const counter = paintCounter(theme, file);
        // Con poco sitio importa más el nombre.
        const isFree = width - INDENT - visibleWidth(counter) - 1;
        const name = trim(escapeLine(file.path), isFree > 4 ? isFree : width - INDENT, "start");
        const left =
            `${chosen ? theme.fg("accent", "▌") : " "} ${paintType(theme, file)} ` +
            theme.fg("text", chosen ? theme.bold(name) : name);
        const line = adjust(onBothSides(left, counter, width), width);
        return chosen && active ? theme.bg("selectedBg", line) : line;
    }

    // «master · recetas»: la rama y la carpeta.
    private drawTree({ branch, name, changes }: Tree, width: number) {
        const { theme } = this;
        const clean = changes.files.length === 0 ? theme.fg("dim", texts().clean) : "";
        const folder = escapeLine(name);
        // Si no caben los dos, se recorta la rama.
        const isFree = width - (clean === "" ? 0 : visibleWidth(clean) + 1);
        const shortBranch = branch && trim(escapeLine(branch), Math.max(isFree - visibleWidth(folder) - 3, 0), "end");
        const rest = trim(shortBranch ? ` · ${folder}` : folder, isFree - visibleWidth(shortBranch ?? ""), "end");
        return onBothSides(theme.fg("accent", theme.bold(shortBranch ?? "")) + theme.fg("muted", rest), clean, width);
    }
}
