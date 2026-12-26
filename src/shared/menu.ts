import type { Theme } from "@earendil-works/pi-coding-agent";
import {
    Input,
    getKeybindings,
    getSelectPageIndex,
    isKeyRepeat,
    matchesKey,
    visibleWidth,
} from "@earendil-works/pi-tui";
import type { Component, Focusable, KeyId, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { keyName } from "./shortcuts.ts";
import { createRows, scroll } from "./rows.ts";
import type { Item, Row } from "./rows.ts";
import { frameLines, frameSide } from "./frame.ts";
import { trim } from "./text.ts";

export const MENU_WIDTH = 66;

// Espacio entre el borde y el texto.
const MARGIN = 3;
// Arriba: borde, búsqueda y separación. Abajo: separación, ayuda y borde.
const ROWS_ABOVE = 3;
const ROWS_BELOW = 3;
// Con menos filas se quita el aire entre el borde y el contenido.
const ROWS_WITH_PADDING = 16;
// Parte de la terminal que ocupa como mucho.
const MAX_HEIGHT = 0.65;

const CLOSE = "esc";

// «completar» es Tab; «confirmar», Enter o un clic.
export type Action = "confirm" | "complete";

export interface Options<T extends Item> {
    // Qué menú es, para quien necesite reconocerlo (la ayuda).
    id?: string;
    items: T[];
    // Sin nada escrito debe devolver la misma lista, que se muestra por grupos.
    filter: (items: T[], search: string) => T[];
    // Las teclas que se muestran a la derecha, como las escribe Pi.
    keysOf: (item: T) => readonly string[];
    // Un texto ya pintado que va a la derecha en vez de las teclas.
    beside?: (item: T) => string;
    texts: { find: string; noResults: string; help: string };
    // Las teclas que abren el menú, que también lo cierran.
    shortcuts: readonly KeyId[];
    theme: Theme;
    // Filas de la terminal, que pueden cambiar con el menú abierto.
    terminalRows: () => number;
    // El del editor.
    border: (text: string) => string;
    onChoose: (item: T, action: Action) => void;
    close: () => void;
    // Tras cada dibujo, la fila de cada elemento visible, contando desde el
    // borde de arriba (la fila 0): para que la ayuda pueda señalarlos.
    onDraw?: (rows: { row: number; item: T; picked: boolean }[]) => void;
}

// Lista por grupos con búsqueda, en un panel para `ctx.ui.custom()` como
// overlay. La comparten el menú de comandos y el de atajos.
export class Menu<T extends Item = Item> implements Component, Focusable {
    readonly id: string | undefined;
    private readonly options: Options<T>;
    private readonly search: Input;
    // La lista completa y lo que queda de ella con lo buscado.
    private allItems: T[];
    private items: T[];
    private rows: Row<T>[];
    private picked = 0;
    private start = 0;
    private padding = 1;
    private height = 1;

    constructor(options: Options<T>) {
        this.options = options;
        this.id = options.id;
        this.search = new Input({
            prompt: "",
            placeholder: options.texts.find,
            placeholderStyle: (text) => options.theme.fg("muted", text),
        });
        this.allItems = options.items;
        this.items = this.allItems;
        this.rows = createRows(this.items, true);
    }

    // El cursor se dibuja en la búsqueda.
    get focused() {
        return this.search.focused;
    }

    set focused(value: boolean) {
        this.search.focused = value;
    }

    invalidate() {}

    // El alto sale de la lista completa: al filtrar, el panel no se mueve.
    render(totalWidth: number) {
        const { terminalRows, border } = this.options;
        const width = totalWidth - 2 * frameSide(totalWidth);
        const terminal = terminalRows();
        this.padding = terminal < ROWS_WITH_PADDING ? 0 : 1;
        const fixedOnes = ROWS_ABOVE + ROWS_BELOW + 2 * this.padding;
        this.height = Math.max(
            1,
            Math.min(
                createRows(this.allItems, true).length,
                Math.max(Math.floor(terminal * MAX_HEIGHT), 12) - fixedOnes,
                terminal - fixedOnes,
            ),
        );
        this.start = scroll(this.rows, this.picked, this.start, this.height);

        const visibleOnes = this.rows.slice(this.start, this.start + this.height);
        const list = visibleOnes.map((row) => this.drawRow(row, width));
        if (visibleOnes.length === 0) {
            list.push(this.line(width, this.options.texts.noResults, "", "muted"));
        }
        while (list.length < this.height) {
            list.push(this.line(width));
        }
        const total = this.items.length;
        const padding = this.padding ? [this.line(width)] : [];
        this.options.onDraw?.(
            visibleOnes.flatMap((row, i) =>
                row.kind === "item"
                    ? [
                          {
                              row: ROWS_ABOVE + this.padding + i,
                              item: row.item,
                              picked: row.index === this.picked,
                          },
                      ]
                    : [],
            ),
        );
        const lines = [
            ...padding,
            this.drawSearch(width),
            this.line(width),
            ...list,
            this.line(width),
            this.line(width, this.options.texts.help, total === 0 ? "" : `${this.picked + 1}/${total}`, "dim"),
            ...padding,
        ];
        return frameLines(lines, totalWidth, border);
    }

    handleInput(data: string) {
        const keys = getKeybindings();
        const latest = this.items.length - 1;
        const page = getSelectPageIndex(keys, data, this.picked, this.items.length, this.height);
        if (this.options.shortcuts.some((shortcut) => matchesKey(data, shortcut))) {
            // Mantener pulsada la tecla que lo abrió no lo cierra.
            if (!isKeyRepeat(data)) {
                this.options.close();
            }
        } else if (keys.matches(data, "tui.select.cancel")) {
            this.options.close();
        } else if (matchesKey(data, "tab")) {
            this.use("complete");
        } else if (keys.matches(data, "tui.select.confirm")) {
            this.use("confirm");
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

    // Cambia los datos de los elementos, que siguen siendo los mismos y en el
    // mismo orden, sin perder lo buscado ni el elegido.
    replaceIt(items: T[]) {
        const index = this.allItems.indexOf(this.items[this.picked]!);
        const { start } = this;
        this.allItems = items;
        this.filter();
        // Con otro título puede dejar de coincidir con lo buscado.
        this.choose(this.items.indexOf(items[index]!));
        this.start = start;
    }

    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (event.type === "wheel" && event.wheelDelta) {
            this.choose(this.picked + Math.sign(event.wheelDelta));
            return { handled: true };
        }
        if (event.button !== "left" || (event.type !== "press" && event.type !== "click")) {
            return undefined;
        }
        const y = event.y - ROWS_ABOVE - this.padding;
        const row = y >= 0 && y < this.height ? this.rows[this.start + y] : undefined;
        if (row?.kind === "item") {
            this.choose(row.index);
            if (event.type === "click") {
                this.use("confirm");
            }
        }
        return { handled: true };
    }

    private choose(index: number) {
        this.picked = Math.max(0, Math.min(index, this.items.length - 1));
    }

    private use(action: Action) {
        const item = this.items[this.picked];
        if (item) {
            this.options.onChoose(item, action);
        }
    }

    private filter() {
        const text = this.search.getValue();
        this.items = this.options.filter(this.allItems, text);
        this.rows = createRows(this.items, this.items === this.allItems);
        this.picked = 0;
        this.start = 0;
    }

    private drawSearch(width: number) {
        const inner = width - 2 * MARGIN;
        const field = inner - CLOSE.length - 1;
        if (field < 1) {
            return this.line(width);
        }
        const margin = " ".repeat(MARGIN);
        return (
            margin +
            this.search.render(field)[0] +
            " " +
            this.options.theme.fg("muted", CLOSE) +
            margin
        );
    }

    private drawRow(row: Row<T>, width: number) {
        const { theme, keysOf, beside } = this.options;
        if (row.kind === "empty") {
            return this.line(width);
        }
        if (row.kind === "group") {
            return theme.bold(this.line(width, row.text, "", "accent"));
        }
        const { title, detail = "" } = row.item;
        const chosen = row.index === this.picked;
        const inner = Math.max(0, width - 2 * MARGIN);
        // Se recorta antes de pintar. Salen las teclas que quepan enteras, y el
        // texto secundario ocupa lo que queda.
        const left = trim(title, inner, "end");
        let isFree = inner - visibleWidth(left);
        const side = beside?.(row.item) ?? "";
        const right = beside
            ? visibleWidth(side) <= isFree - 2
                ? side
                : ""
            : theme.fg("muted", asManyAsFit(keysOf(row.item), isFree - 2));
        isFree -= visibleWidth(right) === 0 ? 0 : visibleWidth(right) + 2;
        const secondary = isFree > 4 ? trim(detail, isFree - 2, "end") : "";
        const half = secondary === "" ? "" : `  ${secondary}`;
        const filler = inner - visibleWidth(left + half + right);

        const margin = " ".repeat(Math.min(MARGIN, Math.floor(width / 2)));
        const rest = width - 2 * margin.length - inner;
        const gap = margin.slice(0, margin.length > 1 ? 1 : 0);
        const line =
            (chosen && gap !== "" ? theme.fg("accent", "▌") + margin.slice(2) : margin.slice(gap.length)) +
            theme.fg("text", chosen ? theme.bold(left) : left) +
            theme.fg(chosen ? "muted" : "dim", half) +
            " ".repeat(Math.max(0, filler)) +
            right +
            margin.slice(gap.length) +
            " ".repeat(Math.max(0, rest));
        // La marca y el fondo no tocan el borde.
        return gap + (chosen ? theme.bg("selectedBg", line) : line) + gap;
    }

    // Una línea del ancho del panel con un texto a cada lado.
    private line(width: number, left = "", right = "", color: "accent" | "muted" | "dim" = "dim") {
        const inner = width - 2 * MARGIN;
        if (inner < 1 || left === "") {
            return " ".repeat(width);
        }
        const text = trim(left, inner, "end");
        const isFree = inner - visibleWidth(text);
        const side = visibleWidth(right) < isFree ? right : "";
        const margin = " ".repeat(MARGIN);
        return (
            margin +
            this.options.theme.fg(color, text + " ".repeat(isFree - visibleWidth(side)) + side) +
            margin
        );
    }
}

// Las primeras teclas que caben en `ancho`, separadas por comas.
function asManyAsFit(keys: readonly string[], width: number) {
    let text = "";
    for (const key of keys) {
        const next = (text === "" ? "" : `${text}, `) + keyName(key);
        if (visibleWidth(next) > width) {
            break;
        }
        text = next;
    }
    return text;
}
