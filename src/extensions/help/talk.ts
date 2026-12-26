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
import { filterOptions } from "./topics.ts";
import type { Option } from "./topics.ts";
import { texts } from "./texts.ts";
import type { TopicId } from "./texts.ts";

// Columnas del contenido cuando null dice algo o se escribe la pregunta. Con
// solo las opciones, las que ellas necesitan.
const TEXT_WIDTH = 56;
// Columnas entre el borde y el contenido.
const MARGIN = 3;
// Filas de la lista que se conservan antes de recortar lo que dice null.
const MIN_LIST = 6;
// Y las del texto que se conservan siempre: ahí avisa de que falta un modelo.
const MIN_TEXT = 2;
// Con menos filas se quita el aire entre las partes y junto a los bordes.
const ROWS_WITH_PADDING = 14;

export type Selection = { kind: "topic"; id: TopicId } | { kind: "question"; text: string };

export interface TalkOptions {
    options: Option[];
    theme: Theme;
    // Sin modelo, null avisa en vez de empezar lo que necesita al agente: la
    // pregunta libre y las lecciones en las que el agente trabaja.
    hasModel: () => boolean;
    needsModel: (topic: TopicId) => boolean;
    environment: NodeJS.ProcessEnv;
    onChoose: (selectionMade: Selection) => void;
    close: () => void;
}

type Color = "accent" | "text" | "muted" | "dim";

// La charla con null, dentro del globo que sale de él (Bocadillo): solo las
// opciones, por grupos, y un campo que las busca. Lo que explica lo dice al
// elegir una.
// «Preguntar otra cosa…» deja solo el campo, para escribir la pregunta.
export class Talk implements Content {
    private readonly o: TalkOptions;
    private readonly search: Input;
    private readonly question: Input;
    private mode: "topics" | "question" = "topics";
    private items: Option[];
    private rows: Row<Option>[];
    private picked = 0;
    private start = 0;
    private height = 1;
    private notice: string | undefined;
    // En qué línea de lo dibujado empieza la lista, para los clics.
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
        this.items = options.options;
        this.rows = createRows(this.items, true);
    }

    get focused() {
        return this._focused;
    }

    set focused(value: boolean) {
        this._focused = value;
        this.search.focused = value && this.mode === "topics";
        this.question.focused = value && this.mode === "question";
    }

    // Lo que dice null ahora. Mientras se elige, nada: habla al elegir.
    balloonText() {
        return this.notice ?? (this.mode === "question" ? texts().freeQuestion : "");
    }

    // Con solo las opciones, el globo se ciñe a la línea más larga, para que
    // quede el mismo margen a los dos lados. Al buscar no cambia.
    get width() {
        if (this.balloonText() !== "") {
            return TEXT_WIDTH;
        }
        const lines = [texts().help, ...this.o.options.flatMap(({ group, title }) => [group, title])];
        return Math.max(...lines.map(visibleWidth)) + 2 * MARGIN;
    }

    draw(width: number, height: number) {
        const t = texts();
        const blank = " ".repeat(width);
        const padding = height < ROWS_WITH_PADDING ? [] : [blank];
        // Cada parte con aire detrás, y el de arriba.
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

        // Quitando el campo, el pie y el aire.
        const isFree = height - 2 - 4 * padding.length;
        const total = Math.min(createRows(this.o.options, true).length, isFree);
        // El aviso ocupa el sitio de parte de la lista: el globo no crece.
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
        // Solo si no se ven todas.
        const counter = this.rows.length > this.height ? `${this.picked + 1}/${this.items.length}` : "";
        this.listRow = padding.length + (said.length > 0 ? said.length + padding.length : 0);
        return parts(said, list, [this.drawField(width, counter)], [this.line(width, t.help, "dim")]);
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
            // Mantener pulsada la tecla que lo abrió no lo cierra.
            if (!isKeyRepeat(data)) {
                this.o.close();
            }
        } else if (keys.matches(data, "tui.select.cancel")) {
            this.o.close();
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
        if (option.id === "other") {
            // Lo buscado sin resultados suele ser ya la pregunta.
            const query = this.search.getValue().trim();
            if (this.items.length === 1 && query !== "") {
                this.question.setValue(query);
            }
            this.changeMode("question");
        } else if (!this.o.needsModel(option.id) || this.o.hasModel()) {
            this.o.onChoose({ kind: "topic", id: option.id });
        } else {
            this.notice = texts().noModel;
        }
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
        this.items = filterOptions(this.o.options, this.search.getValue());
        this.rows = createRows(this.items, this.items === this.o.options);
        this.picked = 0;
        this.start = 0;
        this.notice = undefined;
    }

    private paint(color: Color, text: string) {
        return this.o.theme.fg(color, text);
    }

    // Lo que dice null, en `alto` filas como mucho: si no cabe, se corta.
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

    // La búsqueda, con la cuenta a la derecha, o el campo de la pregunta.
    private drawField(width: number, counter: string) {
        const inner = width - 2 * MARGIN;
        if (inner < 1) {
            return " ".repeat(width);
        }
        const margin = " ".repeat(MARGIN);
        const entry = this.mode === "question" ? this.question : this.search;
        // Con sitio para escribir; si no, sin cuenta.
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
        // La marca y el fondo no tocan el borde.
        return gap + theme.bg("selectedBg", line) + gap;
    }

    // Una línea del ancho del globo con un texto a la izquierda.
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
