import type { Component, Focusable, OverlayOptions, TUI, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { frameLines, frameSide } from "../frame.ts";
import type { Tail } from "../frame.ts";
import { makeTransparent } from "../transparency.ts";
import { noQuestions } from "../tui.ts";
import type { Zone } from "../zones.ts";
import { TRAVEL_FRAME } from "./layer.ts";
import type { Screen } from "./motion.ts";

// Lo que tarda en salir de null hasta su tamaño.
export const SPROUT_DURATION = 180;
// Columnas entre el borde izquierdo y la colita, si null no está pegado a un lado.
const BUBBLE_TAIL = 3;
// Lo que mide al empezar a salir.
const INITIAL_WIDTH = 12;
const INITIAL_HEIGHT = 3;
// Filas que tiene el contenido como poco, aunque el globo tape a null.
const MIN_ROWS = 3;
// Los dos lados del borde.
const BORDERS = 2;
// La fila 0 es de la barra superior.
const BAR_ROWS = 1;

// Dónde cabe un globo que sale de null.
export interface Spot {
    // La colita, en columnas del globo.
    tail: Tail;
    col: number;
    width: number;
    maxHeight: number;
}

// Encima de null o debajo, donde haya más sitio, con la colita sobre su centro.
export function bubbleSpot(nullValue: Zone, screen: Screen, desiredWidth: number): Spot {
    const above = nullValue.row - BAR_ROWS;
    const underneath = screen.rows - (nullValue.row + nullValue.height);
    const up = above >= underneath;
    const width = Math.min(desiredWidth, screen.columnCount);
    const middle = nullValue.col + Math.floor(nullValue.width / 2);
    const col = Math.max(0, Math.min(middle - BUBBLE_TAIL, screen.columnCount - width));
    return {
        // El globo está encima: la colita le sale por abajo.
        tail: { side: up ? "down" : "up", col: middle - col },
        col,
        width,
        maxHeight: Math.max(MIN_ROWS + 2, up ? above : underneath),
    };
}

// Lo que mide un globo de `ancho` por `alto` cuando ha salido en parte (de 0 a
// 1), sin que la colita se mueva de su columna de la pantalla.
export function sprout(spot: Spot, height: number, progress: number) {
    const soft = 1 - (1 - Math.max(0, Math.min(1, progress))) ** 3;
    const between = (initial: number, end: number) =>
        Math.round(Math.min(initial, end) + (end - Math.min(initial, end)) * soft);
    const width = between(INITIAL_WIDTH, spot.width);
    const tail = Math.max(1, Math.min(Math.round((spot.tail.col * width) / spot.width), width - 2));
    return {
        width,
        height: between(INITIAL_HEIGHT, height),
        col: Math.max(0, spot.col + spot.tail.col - tail),
        tail: { ...spot.tail, col: tail },
    };
}

// Lo que va dentro del globo. Las filas del puntero le llegan contadas desde su
// primera línea.
export interface Content extends Focusable {
    // Las columnas que quiere, sin los bordes; puede cambiar.
    readonly width: number;
    // Líneas de exactamente `ancho` columnas; como mucho `alto`, que es 3 o más.
    draw(width: number, height: number): string[];
    handleInput(data: string): void;
    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined;
}

export interface SpeechBubbleOptions {
    tui: TUI;
    content: Content;
    // De dónde sale. Se pide en cada fotograma: null o la terminal cambian.
    nullValue: () => Zone;
    border: (text: string) => string;
}

// Un globo que sale de null, esté donde esté, y toma el teclado: para lo que
// se elige o se escribe hablando con él. El de las explicaciones, que solo se
// lee y viaja con null, es globo.ts.
export class SpeechBubble implements Component, Focusable {
    // Las de su overlay: Pi las guarda por referencia y las lee en cada
    // fotograma, así que el globo sigue a null.
    readonly options: OverlayOptions;
    private readonly o: SpeechBubbleOptions;
    private readonly beginning = Date.now();
    private clock: ReturnType<typeof setInterval> | undefined;
    // Las filas dibujadas por última vez.
    private height = 0;

    constructor(options: SpeechBubbleOptions) {
        this.o = options;
        // Fuera de los bordes se ve la conversación.
        makeTransparent(options.tui);
        const measures = () => sprout(this.spot(), this.height, this.progress());
        const row = () => this.row();
        this.options = {
            visible: noQuestions(options.tui),
            get width() {
                return measures().width;
            },
            get col() {
                return measures().col;
            },
            get row() {
                return row();
            },
        };
        this.clock = setInterval(() => {
            if (this.progress() >= 1) {
                this.dispose();
            }
            options.tui.requestRender();
        }, TRAVEL_FRAME);
        this.clock.unref();
    }

    get focused() {
        return this.o.content.focused;
    }

    set focused(value: boolean) {
        this.o.content.focused = value;
    }

    invalidate() {}

    dispose() {
        clearInterval(this.clock);
        this.clock = undefined;
    }

    // `ancho` es el que dan sus opciones.
    render(width: number) {
        const spot = this.spot();
        const inner = (total: number) => total - 2 * frameSide(total);
        const lines = this.o.content.draw(inner(spot.width), spot.maxHeight - 2);
        const { height, tail } = sprout(spot, lines.length + 2, this.progress());
        // Mientras sale va vacío: el contenido no cabe hasta el final.
        const inside =
            width === spot.width && height === lines.length + 2
                ? lines
                : Array<string>(Math.max(0, height - 2)).fill(" ".repeat(inner(width)));
        this.height = inside.length + 2;
        return frameLines(inside, width, this.o.border, tail);
    }

    handleInput(data: string) {
        this.o.content.handleInput(data);
    }

    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (this.progress() < 1) {
            return undefined;
        }
        const side = frameSide(event.width);
        return this.o.content.handleMouse({ ...event, x: event.x - side, y: event.y - 1 });
    }

    private progress() {
        return Math.min(1, (Date.now() - this.beginning) / SPROUT_DURATION);
    }

    private spot() {
        const { rows, columns } = this.o.tui.terminal;
        return bubbleSpot(
            this.o.nullValue(),
            { rows: rows, columnCount: columns },
            this.o.content.width + BORDERS,
        );
    }

    // Pegado a null por el lado de la colita.
    private row() {
        const nullValue = this.o.nullValue();
        return this.spot().tail.side === "down"
            ? Math.max(0, nullValue.row - this.height)
            : nullValue.row + nullValue.height;
    }
}
