import type { Theme } from "@earendil-works/pi-coding-agent";
import { Container, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { frameLines, frameSide } from "../../shared/frame.ts";
import { adapt, windowInfo } from "./content.ts";
import type { Row } from "./content.ts";
import { texts } from "./texts.ts";

// Espacio entre el borde y el menú a cada lado.
const MARGIN = 2;
// Con menos filas se quita el aire dentro y fuera del panel.
const ROWS_WITH_PADDING = 16;
const CLOSE = "esc";

export interface Options {
    menu: Component;
    // Para los menús de Pi que no muestran ninguno.
    title?: string | undefined;
    // Si Esc lo cierra.
    getsClosed: boolean;
    // El activo en cada fotograma: puede cambiar con el menú abierto.
    topic: () => Theme;
    terminalRows: () => number;
    border: (text: string) => string;
}

// Dibuja un menú de Pi dentro del panel. No recibe el foco: las teclas van
// directamente al menú, como cuando ocupa el sitio del editor.
export class Panel implements Component {
    private readonly options: Options;
    // Un contenedor sabe pasarle el ratón al menú; Pi no exporta cómo hacerlo.
    private readonly box = new Container();
    private rows: Row[] = [];
    // Filas del panel encima de la primera del menú.
    private above = 0;
    private height = 0;
    private width = 0;
    private menuHeight = 0;

    constructor(options: Options) {
        this.options = options;
        this.box.addChild(options.menu);
    }

    // Pi invalida el menú donde está montado.
    invalidate() {}

    render(width: number) {
        const { title, getsClosed, terminalRows, border } = this.options;
        const theme = this.options.topic();
        const inner = this.inner(width);
        const lines = this.box.render(inner);
        const content = adapt(lines);
        if (title !== undefined) {
            content.unshift({ text: theme.fg("accent", theme.bold(title)) }, { text: "" });
        }
        const first = content[0];
        if (getsClosed && first && !first.chosen) {
            const text = first.text.trimEnd();
            const isFree = inner - visibleWidth(text) - CLOSE.length;
            if (isFree > 0) {
                first.text = text + " ".repeat(isFree) + theme.fg("muted", CLOSE);
            }
        }

        const padding = terminalRows() < ROWS_WITH_PADDING ? 0 : 1;
        this.above = 1 + padding;
        // Al filtrar, el menú de Pi encoge: el panel no, para que no salte.
        const maximum = Math.max(1, terminalRows() - 2 - 4 * padding);
        this.height = Math.min(
            maximum,
            Math.max(content.length, width === this.width ? this.height : 0),
        );
        this.width = width;
        this.menuHeight = lines.length;

        const { rows, before, after } = windowInfo(content, this.height);
        const notice = (text: string): Row => ({ text: theme.fg("dim", text) });
        this.rows = [
            ...(before ? [notice(`↑ ${texts().more(before)}`)] : []),
            ...rows,
            ...(after ? [notice(`↓ ${texts().more(after)}`)] : []),
        ];
        const blank: Row = { text: "" };
        const inside = width - 2 * frameSide(width);
        const paintedOnes = [
            ...Array<Row>(padding).fill(blank),
            ...this.rows,
            ...Array<Row>(this.height - this.rows.length + padding).fill(blank),
        ].map((row) => paint(row, inside, this.margin(width), theme));
        return frameLines(paintedOnes, width, border);
    }

    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
        const origin = this.rows[event.y - this.above]?.origin;
        const x = event.x - frameSide(event.width) - this.margin(event.width);
        const inner = this.inner(event.width);
        if (origin === undefined || x < 0 || x >= inner) {
            return { handled: true };
        }
        const result = this.box.handleMouse({
            ...event,
            x,
            y: origin,
            width: inner,
            height: this.menuHeight,
        });
        if (!result) {
            return { handled: true };
        }
        // Pi daría el foco al panel: el menú ya lo tiene.
        const { focus: _focus, ...rest } = result;
        return rest;
    }

    private margin(width: number) {
        return frameSide(width) === 0 ? 0 : MARGIN;
    }

    private inner(width: number) {
        return Math.max(1, width - 2 * (frameSide(width) + this.margin(width)));
    }
}

function paint({ text, chosen }: Row, width: number, margin: number, theme: Theme) {
    const inner = Math.max(1, width - 2 * margin);
    const trimmed = visibleWidth(text) > inner ? truncateToWidth(text, inner, "") : text;
    const side = " ".repeat(margin);
    const filler = " ".repeat(Math.max(0, inner - visibleWidth(trimmed)));
    if (!chosen) {
        return side + trimmed + filler + side;
    }
    // La marca y el fondo no tocan el borde.
    const marker = margin > 0 ? theme.fg("accent", "▌") : "";
    const gap = " ".repeat(Math.max(0, margin - 1));
    const row = marker + trimmed + filler + side.slice(gap.length);
    return gap + withBackground(row, theme.getBgAnsi("selectedBg")) + gap;
}

// Los menús de Pi quitan el fondo al terminar un color: se vuelve a poner.
function withBackground(line: string, background: string) {
    return `${background}${line.replace(/\x1b\[(?:0|49|0;[\d;]*)?m/g, (remove) => remove + background)}\x1b[49m`;
}
