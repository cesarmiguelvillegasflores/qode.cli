import type { Theme } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import type { Component, Focusable, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { CHANGES_KEY, EDITOR_KEY, LAZYGIT_KEY, NULL_KEY } from "../../shared/shortcuts.ts";
import { titledBorder } from "../../shared/box.ts";
import { addUp } from "../../shared/changes.ts";
import type { Tree } from "../../shared/changes.ts";
import type { OpenEditor } from "../../shared/editor/file.ts";
import { MINI_WIDTH } from "../../shared/pet.ts";
import { trim } from "../../shared/text.ts";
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

// Los dos bordes y la ayuda.
const FIXED_ROWS = 3;
// Un borde y un espacio a cada lado.
const SIDES = 4;
const SEPARATOR = " │ ";
// Con menos columnas, la lista y el diff se turnan.
const COLUMNS_FOR_TWO = 80;
const PART_OF_LIST = 0.3;
const MIN_LIST = 28;
const MAX_LIST = 50;
// null en miniatura debajo de la lista, si a ella le quedan bastantes filas.
const NULL_HEIGHT = 4;
const HEIGHT_FOR_NULL = 16;

export interface Options extends ViewerOptions {
    trees: readonly Tree[];
    // La ruta absoluta del que se abre ya, con el teclado en su diff: al salir de él
    // se cierra todo.
    initial?: string | undefined;
    // Un editor para ese archivo, que llama a `cerrar` al acabar, o por qué no se puede.
    openEditor: (picked: Selectable, line: number | undefined, close: () => void) => Promise<OpenEditor | string>;
    // Lo abre en el editor del usuario. Al cerrarlo hay que llamar a `releer()` de la vista.
    openInItsOwn: (picked: Selectable, line: number | undefined) => void;
    // Si lo usa también para editar aquí.
    alwaysInItsOwn: () => boolean;
    // Los cambios que hay ahora.
    reread: () => Promise<readonly Tree[] | undefined>;
    // Al cerrarlo hay que llamar a `releer()` de la vista.
    openLazygit: () => void;
    // null, si no está ocupado en otra parte.
    createGuide?: (host: Host) => Guide;
    theme: Theme;
    terminalRows: () => number;
    border: (text: string) => string;
    close: () => void;
}

// Dónde quedó cada cosa en el último dibujo, para el ratón.
interface Spot {
    // La primera columna del diff; 0 si ocupa todo el ancho.
    diff: number;
    buttons: readonly PlacedButton[];
    width: number;
    // Las filas del cuerpo, entre los bordes y el pie.
    height: number;
}

// A pantalla completa: los archivos cambiados a la izquierda y, a la derecha, el
// elegido entero con sus cambios, donde también se edita. El teclado está en uno de los dos.
export class View implements Component, Focusable {
    private readonly options: Options;
    private trees: readonly Tree[];
    private readonly list: List;
    private readonly viewer: Viewer;
    private inDiff = false;
    // En el sitio del diff, y entonces el teclado es suyo.
    private isEditing: OpenEditor | undefined;
    private opening = false;
    private closed = false;
    private notice = "";
    private focusedOne = false;
    private readonly guide: Guide | undefined;
    private spot: Spot;

    constructor(options: Options) {
        this.options = options;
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

    // El cursor se dibuja en la búsqueda.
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
            // Mantener pulsada la tecla que la abrió no la cierra.
            if (!isKeyRepeat(data)) {
                this.options.close();
            }
        } else if (matchesKey(data, EDITOR_KEY)) {
            this.askToEdit(data, true);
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
        // Antes que cancelar: con algo señalado, ctrl+c lo copia.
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
        // Con una sola columna, está la que tiene el teclado.
        const overDiff = diff === 0 ? this.inDiff || this.isEditing !== undefined : event.x >= diff;
        const footer = event.y === event.height - 2;
        if (this.isEditing) {
            const { editor } = this.isEditing;
            const presses = event.type === "click" && event.button === "left";
            // Al arrastrar para seleccionar se puede salir de su sitio.
            if (event.type === "drag" || (overDiff && !footer)) {
                return editor.handleMouse({ ...event, x: event.x - (diff || SIDES / 2), y: event.y - 1 });
            }
            if (footer && presses) {
                editor.pressFooter(event.x - SIDES / 2);
            } else if (presses && this.list.hasFileAt(event.y - 1)) {
                // Ir a otro archivo: con cambios sin guardar, pregunta y se queda.
                editor.exit();
            }
            if (this.isEditing || !presses || footer) {
                return { handled: true };
            }
        }
        if (this.guide?.talking && event.button === "left" && event.type === "press") {
            // Señalar o elegir otra cosa: null ya terminó con esto.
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
                // Con las dos columnas, su diff ya se ve.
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
        }
    }

    // Lo señalado en el archivo elegido o, sin nada, sus cambios.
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
        // Se explica en el archivo, y después se suele querer mirar por él.
        this.moveToDiff(true);
        this.guide.explain({ picked, lines, pointed, change });
    }

    private nullHome(): Zone | undefined {
        const { diff, height } = this.spot;
        if (diff === 0 || height < HEIGHT_FOR_NULL) {
            return undefined;
        }
        // Las últimas filas del cuerpo, tras el borde de arriba.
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
        // Lo que ya no está no se puede editar.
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
            // Por donde está el cursor: al llegar, la primera línea que cambió.
            const isOpen = await this.options.openEditor(picked, this.viewer.currentLine, () => {
                void this.stopEditing();
            });
            if (typeof isOpen === "string") {
                this.notice = isOpen;
            } else if (this.closed) {
                isOpen.release();
            } else {
                // Mientras se abría pudo elegirse otro.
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

    // Vuelve al diff, ya con lo que se guardó.
    private async stopEditing() {
        this.isEditing?.release();
        this.isEditing = undefined;
        this.focused = this.focusedOne;
        await this.reread();
    }

    /** Dice algo en el pie, hasta la próxima tecla. */
    announce(text: string) {
        this.notice = text;
        this.options.redraw();
    }

    /** Lee otra vez los cambios, que pudieron cambiar fuera de la vista. */
    async reread() {
        const trees = await this.options.reread().catch(() => undefined);
        if (trees) {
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
        const title =
            theme.fg("accent", theme.bold(t.title)) + theme.fg("muted", ` · ${t.worktrees(this.trees.length)}`);
        const row = (text: string) => `${border("│")} ${text} ${border("│")}`;
        return [
            titledBorder(theme, border, width, title, total),
            ...this.drawBody(inner, height, width >= COLUMNS_FOR_TWO).map(row),
            row(adjust(this.drawFooter(inner), inner)),
            border(`╰${"─".repeat(Math.max(0, width - 2))}╯`),
        ];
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
        if (picked && picked.file.kind !== "deleted") {
            // En la lista, las letras son de la búsqueda.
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
